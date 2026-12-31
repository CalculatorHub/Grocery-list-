export type LanguageCode = 'te' | 'en';

export type UnitType = 'weight' | 'liquid' | 'piece';

export type CategorySectionId = 'fresh' | 'grocery-kitchen' | 'snacks-drinks';

export interface CatalogItemTuple {
  te: string;
  en: string;
  defaultQty: string;
  estPrice?: number;
}

export interface CatalogCategory {
  id: string;
  section: CategorySectionId;
  te: string;
  en: string;
  unitType: UnitType;
  imageUrl?: string;
  imageAlt: string;
  items: CatalogItemTuple[];
}

export interface CategorySectionMeta {
  id: CategorySectionId;
  en: string;
  te: string;
}

export interface GroceryItem {
  id: string;
  te: string;
  en: string;
  qty: string;
  price: number;
  purchased: boolean;
  cat: string;
  createdAt?: string;
  updatedByName?: string;
}

export type ActiveTab = 'home' | 'list' | 'history' | 'profile';

export type ListFilter = 'all' | 'pending' | 'purchased';

export interface SharedListDoc {
  id: string;
  ownerId: string;
  title: string;
  monthKey: string;
  monthlyBudget: number;
  shareEnabled: boolean;
  inviteCode: string;
  expiresAt?: Date | null;
}

export interface SharedListMemberDoc {
  uid: string;
  displayName: string;
  role: 'owner' | 'editor';
  inviteCode: string;
}
