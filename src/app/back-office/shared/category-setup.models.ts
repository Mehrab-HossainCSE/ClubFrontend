// Item Setup pages: Main Category, Category, Brand Setup (ClubManagement.Models.BackOffice.CategorySetupModels).

// ---------- Main Category ----------

export interface MainCategory {
  Id: number;
  /** MainCategory_Id ("M1"). */
  Code: string;
  Name: string;
  AllowDiscount: boolean;
  HasImage: boolean;
  CategoryCount: number;
}

export interface SaveMainCategoryRequest {
  Id: number | null;
  Name: string;
  AllowDiscount: boolean;
  /** Base64 JPEG thumbnail; null keeps the stored image. */
  Image: string | null;
}

// ---------- Category ----------

export interface Category {
  Id: number;
  /** Category_Id ("C1"). */
  Code: string;
  Name: string;
  MainCategoryCode: string;
  MainCategoryName: string;
  Vat: number;
  ServiceCharge: number;
  HasImage: boolean;
  ItemCount: number;
}

export interface CategoryMainOption {
  Code: string;
  Name: string;
}

export interface CategoriesResponse {
  Categories: Category[];
  /** By name; the first is legacy's default. */
  MainCategories: CategoryMainOption[];
  CanDelete: boolean;
}

export interface SaveCategoryRequest {
  Id: number | null;
  MainCategoryCode: string;
  Name: string;
  /** null when empty (saved as 0). */
  Vat: number | null;
  ServiceCharge: number | null;
  Image: string | null;
}

// ---------- Brand ----------

export interface Brand {
  Id: number;
  Name: string;
  Country: string;
  ItemCount: number;
}

export interface BrandsResponse {
  Brands: Brand[];
  CanDelete: boolean;
}

export interface SaveBrandRequest {
  Id: number | null;
  Name: string;
  Country: string;
}
