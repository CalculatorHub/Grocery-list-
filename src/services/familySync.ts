import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  GroceryItem,
  SharedListDoc,
  SharedListMemberDoc,
} from '../types/grocery';
import { appLogger } from '../utils/logger';

function generateToken(length = 16): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-';
  const bytes = new Uint8Array(length);
  const cryptoApi = globalThis.crypto;
  if (!cryptoApi?.getRandomValues) {
    throw new Error('Secure random number generator is unavailable in this browser.');
  }
  cryptoApi.getRandomValues(bytes);
  return Array.from(bytes, (b) => chars[b % chars.length]).join('');
}

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120) || generateToken(12);
}

function sortSharedItems(list: GroceryItem[]): GroceryItem[] {
  return [...list].sort((a, b) => {
    const timeA = a.createdAt || '';
    const timeB = b.createdAt || '';
    if (timeA !== timeB) {
      return timeB.localeCompare(timeA);
    }
    const nameCompare = (a.en || a.te || '').localeCompare(b.en || b.te || '');
    if (nameCompare !== 0) return nameCompare;
    return a.id.localeCompare(b.id);
  });
}

export async function createLiveSharedList(params: {
  title: string;
  monthKey: string;
  monthlyBudget: number;
  items: GroceryItem[];
  expiresInDays: number | null;
}): Promise<{ listId: string; inviteCode: string }> {
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication required');

  const listId = `mg_${generateToken(14)}`;
  const inviteCode = generateToken(16);
  const displayName = (user.displayName || user.email || 'Owner').slice(0, 80);

  const listPath = `sharedLists/${listId}`;
  const listRef = doc(db, 'sharedLists', listId);

  const listPayload: Record<string, unknown> = {
    ownerId: user.uid,
    title: params.title.trim().slice(0, 120) || 'Mana Grocery List',
    monthKey: params.monthKey,
    monthlyBudget: Math.max(0, Math.min(10000000, Number(params.monthlyBudget) || 0)),
    shareEnabled: true,
    inviteCode,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (params.expiresInDays && params.expiresInDays > 0) {
    const expiryDate = new Date(Date.now() + params.expiresInDays * 24 * 60 * 60 * 1000);
    listPayload.expiresAt = Timestamp.fromDate(expiryDate);
  }

  try {
    await setDoc(listRef, listPayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, listPath);
  }

  const memberPath = `sharedLists/${listId}/members/${user.uid}`;
  try {
    await setDoc(doc(db, 'sharedLists', listId, 'members', user.uid), {
      uid: user.uid,
      displayName,
      role: 'owner',
      inviteCode,
      joinedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, memberPath);
  }

  // Write existing items in chunks <= 200
  const itemsToSync = params.items.slice(0, 200);
  if (itemsToSync.length > 0) {
    const batch = writeBatch(db);
    for (const item of itemsToSync) {
      const itemId = sanitizeId(item.id);
      const itemRef = doc(db, 'sharedLists', listId, 'items', itemId);
      batch.set(itemRef, {
        te: (item.te || '').slice(0, 120),
        en: (item.en || '').slice(0, 120),
        qty: (item.qty || '1 kg').slice(0, 40),
        price: Math.max(0, Math.min(10000000, Number(item.price) || 0)),
        purchased: Boolean(item.purchased),
        cat: (item.cat || 'General').slice(0, 80),
        updatedByUid: user.uid,
        updatedByName: displayName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `sharedLists/${listId}/items`);
    }
  }

  return { listId, inviteCode };
}

export async function joinSharedListByInvite(
  listId: string,
  inviteCode: string
): Promise<{ title: string }> {
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication required');

  const cleanListId = sanitizeId(listId);
  const cleanCode = inviteCode.trim().slice(0, 64);
  if (!cleanCode) {
    throw new Error('Invalid invite code');
  }
  const displayName = (user.displayName || user.email || 'Family Member').slice(0, 80);

  // Check if user already has a member record (e.g. owner or existing editor)
  const memberRef = doc(db, 'sharedLists', cleanListId, 'members', user.uid);
  const memberPath = `sharedLists/${cleanListId}/members/${user.uid}`;
  let alreadyMember = false;
  try {
    const existingMember = await getDoc(memberRef);
    alreadyMember = existingMember.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, memberPath);
  }

  if (!alreadyMember) {
    try {
      await setDoc(memberRef, {
        uid: user.uid,
        displayName,
        role: 'editor',
        inviteCode: cleanCode,
        joinedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, memberPath);
    }
  }

  const listPath = `sharedLists/${cleanListId}`;
  let title = 'Shared Family Grocery List';
  try {
    const snap = await getDoc(doc(db, 'sharedLists', cleanListId));
    if (!snap.exists()) {
      throw new Error('Shared list not found');
    }
    const data = snap.data();
    title = typeof data.title === 'string' && data.title ? data.title : title;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, listPath);
  }

  const bookmarkPath = `users/${user.uid}/joinedLists/${cleanListId}`;
  try {
    const bookmarkRef = doc(db, 'users', user.uid, 'joinedLists', cleanListId);
    await setDoc(
      bookmarkRef,
      {
        listId: cleanListId,
        title: title.slice(0, 120),
        joinedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, bookmarkPath);
  }

  return { title };
}

export async function loadUserSharedLists(
  uid: string
): Promise<Array<{ listId: string; title: string; role: 'owner' | 'editor' }>> {
  const results: Array<{ listId: string; title: string; role: 'owner' | 'editor' }> = [];
  const seen = new Set<string>();

  try {
    const ownedSnap = await getDocs(
      query(collection(db, 'sharedLists'), where('ownerId', '==', uid), limit(20))
    );
    ownedSnap.forEach((d) => {
      const data = d.data();
      seen.add(d.id);
      results.push({
        listId: d.id,
        title: String(data.title || 'Shared List'),
        role: 'owner',
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'sharedLists');
  }

  try {
    const joinedSnap = await getDocs(
      query(collection(db, 'users', uid, 'joinedLists'), limit(20))
    );
    joinedSnap.forEach((d) => {
      if (!seen.has(d.id)) {
        const data = d.data();
        results.push({
          listId: d.id,
          title: String(data.title || 'Family List'),
          role: 'editor',
        });
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `users/${uid}/joinedLists`);
  }

  return results;
}

export function subscribeToSharedList(
  listId: string,
  onList: (list: SharedListDoc | null) => void,
  onItems: (items: GroceryItem[]) => void,
  onPermissionError: (err: Error) => void
): () => void {
  const listRef = doc(db, 'sharedLists', listId);
  const unsubList = onSnapshot(
    listRef,
    (snap) => {
      if (!snap.exists()) {
        onList(null);
        return;
      }
      const d = snap.data();
      onList({
        id: snap.id,
        ownerId: String(d.ownerId || ''),
        title: String(d.title || 'Shared List'),
        monthKey: String(d.monthKey || ''),
        monthlyBudget: Number(d.monthlyBudget) || 0,
        shareEnabled: Boolean(d.shareEnabled),
        inviteCode: String(d.inviteCode || ''),
        expiresAt: d.expiresAt instanceof Timestamp ? d.expiresAt.toDate() : null,
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, `sharedLists/${listId}`);
      } catch (wrapped) {
        onPermissionError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );

  const itemsQuery = query(collection(db, 'sharedLists', listId, 'items'), limit(200));
  const unsubItems = onSnapshot(
    itemsQuery,
    (snap) => {
      const next: GroceryItem[] = [];
      snap.forEach((d) => {
        const data = d.data();
        next.push({
          id: d.id,
          te: String(data.te || ''),
          en: String(data.en || ''),
          qty: String(data.qty || '1 kg'),
          price: Number(data.price) || 0,
          purchased: Boolean(data.purchased),
          cat: String(data.cat || 'General'),
          createdAt:
            data.createdAt instanceof Timestamp ? data.createdAt.toDate().toISOString() : undefined,
          updatedByName: typeof data.updatedByName === 'string' ? data.updatedByName : undefined,
        });
      });
      onItems(sortSharedItems(next));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, `sharedLists/${listId}/items`);
      } catch (wrapped) {
        onPermissionError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );

  return () => {
    unsubList();
    unsubItems();
  };
}

export function subscribeToSharedMembers(
  listId: string,
  onMembers: (members: SharedListMemberDoc[]) => void
): () => void {
  const membersQuery = query(collection(db, 'sharedLists', listId, 'members'), limit(30));
  return onSnapshot(
    membersQuery,
    (snap) => {
      const list: SharedListMemberDoc[] = [];
      snap.forEach((d) => {
        const data = d.data();
        list.push({
          uid: String(data.uid || d.id),
          displayName: String(data.displayName || 'Member'),
          role: data.role === 'owner' ? 'owner' : 'editor',
          inviteCode: String(data.inviteCode || ''),
        });
      });
      onMembers(list);
    },
    (error) => {
      appLogger.warn('SharedList', 'Unable to listen to shared list members', { error });
    }
  );
}

export async function updateSharedItemFields(
  listId: string,
  itemId: string,
  fields: Partial<Pick<GroceryItem, 'te' | 'en' | 'qty' | 'price' | 'purchased' | 'cat'>>
): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication required');
  const displayName = (user.displayName || user.email || 'Member').slice(0, 80);
  const path = `sharedLists/${listId}/items/${itemId}`;
  const sanitizedPayload: Record<string, unknown> = {
    updatedByUid: user.uid,
    updatedByName: displayName,
    updatedAt: serverTimestamp(),
  };
  if (typeof fields.te === 'string') sanitizedPayload.te = fields.te.slice(0, 120);
  if (typeof fields.en === 'string') sanitizedPayload.en = fields.en.slice(0, 120);
  if (typeof fields.qty === 'string') sanitizedPayload.qty = fields.qty.slice(0, 40) || '1 kg';
  if (typeof fields.price === 'number') {
    sanitizedPayload.price = Math.max(0, Math.min(10000000, Number(fields.price) || 0));
  }
  if (typeof fields.purchased === 'boolean') sanitizedPayload.purchased = fields.purchased;
  if (typeof fields.cat === 'string') sanitizedPayload.cat = fields.cat.slice(0, 80) || 'General';

  try {
    await updateDoc(doc(db, 'sharedLists', listId, 'items', itemId), sanitizedPayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function addSharedItem(
  listId: string,
  item: Omit<GroceryItem, 'id'>
): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication required');
  const displayName = (user.displayName || user.email || 'Member').slice(0, 80);
  const itemId = `item_${generateToken(10)}`;
  const path = `sharedLists/${listId}/items/${itemId}`;
  try {
    await setDoc(doc(db, 'sharedLists', listId, 'items', itemId), {
      te: (item.te || '').slice(0, 120),
      en: (item.en || '').slice(0, 120),
      qty: (item.qty || '1 kg').slice(0, 40),
      price: Math.max(0, Math.min(10000000, Number(item.price) || 0)),
      purchased: Boolean(item.purchased),
      cat: (item.cat || 'General').slice(0, 80),
      updatedByUid: user.uid,
      updatedByName: displayName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteSharedItem(listId: string, itemId: string): Promise<void> {
  if (!auth.currentUser) throw new Error('Authentication required');
  const path = `sharedLists/${listId}/items/${itemId}`;
  try {
    await deleteDoc(doc(db, 'sharedLists', listId, 'items', itemId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function updateSharedListSettings(
  listId: string,
  updates: {
    shareEnabled?: boolean;
    monthlyBudget?: number;
    inviteCode?: string;
    expiresInDays?: number | null;
  }
): Promise<void> {
  if (!auth.currentUser) throw new Error('Authentication required');
  const path = `sharedLists/${listId}`;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (typeof updates.shareEnabled === 'boolean') {
    payload.shareEnabled = updates.shareEnabled;
  }
  if (typeof updates.monthlyBudget === 'number') {
    payload.monthlyBudget = Math.max(0, Math.min(10000000, updates.monthlyBudget));
  }
  if (updates.inviteCode) {
    payload.inviteCode = updates.inviteCode;
  }
  if (updates.expiresInDays && updates.expiresInDays > 0) {
    payload.expiresAt = Timestamp.fromDate(
      new Date(Date.now() + updates.expiresInDays * 24 * 60 * 60 * 1000)
    );
  }
  try {
    await updateDoc(doc(db, 'sharedLists', listId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeSharedMember(listId: string, memberUid: string): Promise<void> {
  if (!auth.currentUser) throw new Error('Authentication required');
  const path = `sharedLists/${listId}/members/${memberUid}`;
  try {
    await deleteDoc(doc(db, 'sharedLists', listId, 'members', memberUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function createInviteToken(): string {
  return generateToken(16);
}
