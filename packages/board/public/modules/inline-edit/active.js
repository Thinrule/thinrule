export let activeInlineTextEdit = null;

export function getInlineEdit() { return activeInlineTextEdit; }

export function setInlineEdit(edit) { activeInlineTextEdit = edit; }
