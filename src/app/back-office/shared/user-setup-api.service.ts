import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AppConfig } from '../../core/services/app-config';
import { BackOfficeResult } from './back-office.models';
import { ChangePasswordData, ConferenceLogResponse, SaveSetupUserRequest, UserSetupResponse } from './user-setup.models';

/** Calls the Settings API (User Setup, Change Password, Conference Log Clear). Read failures with apiErrorMessage(). */
@Injectable({ providedIn: 'root' })
export class UserSetupApiService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = AppConfig.apiUrl;

  // ---------- User Setup ----------

  getUsers(): Observable<UserSetupResponse> {
    return this.http.get<UserSetupResponse>(`${this.apiUrl}UserSetup/Users`);
  }

  saveUser(request: SaveSetupUserRequest): Observable<BackOfficeResult> {
    return this.http.post<BackOfficeResult>(`${this.apiUrl}UserSetup/Save`, request);
  }

  deleteUser(userId: string): Observable<BackOfficeResult> {
    return this.http.post<BackOfficeResult>(`${this.apiUrl}UserSetup/Delete`, { UserId: userId });
  }

  // ---------- Change Password ----------

  getChangePasswordData(): Observable<ChangePasswordData> {
    return this.http.get<ChangePasswordData>(`${this.apiUrl}ChangePassword/Data`);
  }

  changePassword(request: { UserId: string; Password: string; ConfirmPassword: string }): Observable<BackOfficeResult> {
    return this.http.post<BackOfficeResult>(`${this.apiUrl}ChangePassword/Change`, request);
  }

  // ---------- Conference Log Clear ----------

  getConferenceLogs(): Observable<ConferenceLogResponse> {
    return this.http.get<ConferenceLogResponse>(`${this.apiUrl}ConferenceLogClear/Logs`);
  }

  clearConferenceUser(userId: string): Observable<BackOfficeResult> {
    return this.http.post<BackOfficeResult>(`${this.apiUrl}ConferenceLogClear/Clear`, { UserId: userId });
  }

  clearAllConference(): Observable<BackOfficeResult> {
    return this.http.post<BackOfficeResult>(`${this.apiUrl}ConferenceLogClear/ClearAll`, {});
  }

  rebuildIndexes(): Observable<BackOfficeResult> {
    return this.http.post<BackOfficeResult>(`${this.apiUrl}ConferenceLogClear/RebuildIndexes`, {});
  }
}
