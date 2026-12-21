// ---------- User Setup (UsersSM) ----------

/** A UsersSM user as User Setup lists it; the password is never sent. */
export interface SetupUser {
  UserId: string;
  UserName: string;
  Designation: string;
  /** Department.ID, or null when no kitchen is set. */
  KitchenId: number | null;
  KitchenName: string;
  IsAdmin: boolean;
  IsDeletePermission: boolean;
  /** UsersSM.up02: may sign in to Back Office. */
  HasBackOfficeAccess: boolean;
}

export interface UserSetupResponse {
  Users: SetupUser[];
  Kitchens: { Id: number; Name: string }[];
  /** The signed-in user may delete (UsersSM.isDeletePermission = 'Y'). */
  CanDelete: boolean;
  CurrentUserId: string;
}

export interface SaveSetupUserRequest {
  IsNew: boolean;
  UserId: string;
  UserName: string;
  Designation: string;
  KitchenId: number | null;
  Password: string;
  ConfirmPassword: string;
  IsAdmin: boolean;
  IsDeletePermission: boolean;
  HasBackOfficeAccess: boolean;
}

// ---------- Change Password ----------

export interface ChangePasswordUser {
  UserId: string;
  UserName: string;
  Designation: string;
}

export interface ChangePasswordData {
  /** Admins pick any user; others change only their own password. */
  CanChooseUser: boolean;
  Users: ChangePasswordUser[];
  /** The signed-in user, when they are a UsersSM user ('' for the development super user). */
  CurrentUserId: string;
}

// ---------- Conference Log Clear ----------

export interface ConferenceLog {
  UserId: string;
  UserName: string;
  Counters: string[];
  Sessions: number;
  OpenOrderLines: number;
  /** The signed-in user: cleared only with Remove All. */
  IsCurrentUser: boolean;
}

export interface ConferenceLogResponse {
  Logs: ConferenceLog[];
  /** Sign-ins with no user id; only Remove All clears them. */
  BlankSessions: number;
  TotalSessions: number;
  /** Every open desktop order line, including users with no sign-in row. */
  TotalOpenOrderLines: number;
}
