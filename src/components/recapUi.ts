import { create } from "zustand";

/** Whether every tile shows its owner's game recap. */
export const useRecapUi = create<{ open: boolean; show: () => void; hide: () => void }>((set) => ({
  open: false,
  show: () => set({ open: true }),
  hide: () => set({ open: false }),
}));
