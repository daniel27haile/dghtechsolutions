import { CanDeactivateFn } from '@angular/router';

/** Implemented by long admin forms that should warn before discarding edits. */
export interface HasUnsavedChanges {
  hasUnsavedChanges(): boolean;
}

export const unsavedChangesGuard: CanDeactivateFn<HasUnsavedChanges> = (component) =>
  !component?.hasUnsavedChanges?.() || confirm('You have unsaved changes. Leave this page and discard them?');
