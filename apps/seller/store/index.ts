"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { User } from "@yukizi/utils";
import { clearTokens } from "@/lib/tokenStorage";

interface SellerAuth { user: User | null; isAuth: boolean; setUser: (u: User | null) => void; logout: () => void; }
export const useSellerAuth = create<SellerAuth>()(persist((set) => ({
  user: null, isAuth: false,
  setUser: (user) => set({ user, isAuth: !!user }),
  // Signing out must remove the tokens too, not just the on-screen state.
  logout: () => { clearTokens(); set({ user: null, isAuth: false }); },
}), { name: "pb-seller-auth" }));
