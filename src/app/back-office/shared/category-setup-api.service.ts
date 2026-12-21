import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, of } from 'rxjs';
import { AppConfig } from '../../core/services/app-config';
import { BackOfficeResult } from './back-office.models';
import {
  Brand,
  BrandsResponse,
  CategoriesResponse,
  Category,
  MainCategory,
  SaveBrandRequest,
  SaveCategoryRequest,
  SaveMainCategoryRequest,
} from './category-setup.models';

/** Calls the Item Setup API for Main Category, Category and Brand Setup. */
@Injectable({ providedIn: 'root' })
export class CategorySetupApiService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = AppConfig.apiUrl;

  // ---------- Main Category ----------

  getMainCategories(): Observable<MainCategory[]> {
    return this.http.get<MainCategory[]>(`${this.apiUrl}MainCategory/MainCategories`);
  }

  saveMainCategory(request: SaveMainCategoryRequest): Observable<BackOfficeResult<MainCategory>> {
    return this.http.post<BackOfficeResult<MainCategory>>(`${this.apiUrl}MainCategory/Save`, request);
  }

  /** An object URL for the stored image (the caller revokes it), or null when there is none. */
  mainCategoryImage(id: number): Observable<string | null> {
    return this.image(`MainCategory/Image`, id);
  }

  // ---------- Category ----------

  getCategories(): Observable<CategoriesResponse> {
    return this.http.get<CategoriesResponse>(`${this.apiUrl}Category/Categories`);
  }

  saveCategory(request: SaveCategoryRequest): Observable<BackOfficeResult<Category>> {
    return this.http.post<BackOfficeResult<Category>>(`${this.apiUrl}Category/Save`, request);
  }

  deleteCategory(id: number): Observable<BackOfficeResult> {
    return this.http.post<BackOfficeResult>(`${this.apiUrl}Category/Delete`, { Id: id });
  }

  categoryImage(id: number): Observable<string | null> {
    return this.image(`Category/Image`, id);
  }

  // ---------- Brand Setup ----------

  getBrands(): Observable<BrandsResponse> {
    return this.http.get<BrandsResponse>(`${this.apiUrl}BrandSetup/Brands`);
  }

  saveBrand(request: SaveBrandRequest): Observable<BackOfficeResult<Brand>> {
    return this.http.post<BackOfficeResult<Brand>>(`${this.apiUrl}BrandSetup/Save`, request);
  }

  deleteBrand(id: number): Observable<BackOfficeResult> {
    return this.http.post<BackOfficeResult>(`${this.apiUrl}BrandSetup/Delete`, { Id: id });
  }

  private image(path: string, id: number): Observable<string | null> {
    return this.http.get(`${this.apiUrl}${path}`, { params: { id }, responseType: 'blob' }).pipe(
      map((blob) => URL.createObjectURL(blob)),
      catchError(() => of(null))
    );
  }
}
