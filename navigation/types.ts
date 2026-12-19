import type { NavigatorScreenParams } from "@react-navigation/native";

import type { Ritual } from "../services/api";

export type SavedRitual = Ritual & {
  month: string;
  monthNumber: number;
  year: number;
  dateSaved: string;
};

export type ProfileStackParamList = {
  ProfilMain: undefined;
  Personalized: undefined;
  Apropos: undefined;
  Legal: undefined;
  Confidentiality: undefined;
  DataPolicy: undefined;
  CGU: undefined;
  CGV: undefined;
  Billing: undefined;
  Subscription: undefined;
  Auth: { mode?: "auth" | "edit" } | undefined;
  ForgotPassword: { email?: string } | undefined;
};

export type RootTabParamList = {
  Accueil: undefined;
  Rituel:
  | {
    fromFavorites?: boolean;
    favorite?: SavedRitual;
    mode?: "reading" | "audio" | "anchor" | "discovery";
  }
  | undefined;
  "Méditation": undefined;
  Favoris: undefined;
  Historique: undefined;
  Profil: NavigatorScreenParams<ProfileStackParamList> | undefined;
};