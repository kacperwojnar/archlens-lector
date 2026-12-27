import { useSyncExternalStore } from 'react'

/* A value outside React that components can follow. Work that must go on while its page is closed keeps its state here. */
export interface Store<T> {
  get(): T
  set(next: T | ((was: T) => T)): void
  subscribe(heard: () => void): () => void
}

export function createStore<T>(first: T): Store<T> {
  let now = first
  const listeners = new Set<() => void>()
  return {
    get: () => now,
    set(next) {
      const value = typeof next === 'function' ? (next as (was: T) => T)(now) : next
      if (Object.is(value, now)) return
      now = value
      listeners.forEach((heard) => heard())
    },
    subscribe(heard) {
      listeners.add(heard)
      return () => listeners.delete(heard)
    },
  }
}

export const useStore = <T>(store: Store<T>): T => useSyncExternalStore(store.subscribe, store.get)
