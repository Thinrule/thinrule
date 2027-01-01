// Only callbacks owned by the entry point cross this boundary.
export const actions = Object.create(null);

export function registerActions(callbacks) {
  if (Object.isFrozen(actions)) throw new Error('Board actions already registered');
  for (const [name, callback] of Object.entries(callbacks)) {
    if (typeof callback !== 'function') throw new TypeError('Invalid board action ' + name);
  }
  Object.freeze(Object.assign(actions, callbacks));
}
