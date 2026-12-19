import { create } from "zustand";

/** Seats whose tile is flipped to show their own history. */
export const useHistoryUi = create<{ seats: string[]; open: (id: string) => void; close: (id: string) => void }>(
  (set) => ({
    seats: [],
    open: (id) => set((s) => ({ seats: s.seats.includes(id) ? s.seats : [...s.seats, id] })),
    close: (id) => set((s) => ({ seats: s.seats.filter((x) => x !== id) })),
  }),
);
