import { createContext, useContext } from 'react'

// Il contesto e l'hook stanno qui, separati dal Provider (UtenteContesto.jsx):
// un file .jsx che esporta sia un componente sia un hook rompe il fast refresh.
export const UtenteContesto = createContext(null)

export function useUtente() {
  return useContext(UtenteContesto)
}
