export type UserRole = "user" | "founder";

export type AuthenticatedUser = {
  _id: string;
  loryaneId: string;
  email: string;
  pseudo: string | null;
  avatar: string | null;
  isFreemium: boolean;
  role: UserRole;
};

export type AuthSession = {
  token: string;
  user: AuthenticatedUser;
};
