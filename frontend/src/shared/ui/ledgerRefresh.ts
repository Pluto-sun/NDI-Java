import { createContext, useContext } from 'react';

// A mutation only invalidates the list behind the current overlay.
export const LedgerRevision = createContext(0);
export const LedgerSaved = createContext<() => void>(() => {});
export const useLedgerRevision = () => useContext(LedgerRevision);
export const useLedgerSaved = () => useContext(LedgerSaved);
