import { Injectable, signal } from '@angular/core';

export type AuthModalTab     = 'signin' | 'signup';
export type AuthModalAction  = 'checkout' | null;

/**
 * Lightweight signal-based service that controls the authentication modal.
 * Any component can open the modal, optionally specifying a pending action that
 * will be executed automatically after the user authenticates successfully.
 */
@Injectable({ providedIn: 'root' })
export class AuthModalService {
  readonly isOpen        = signal(false);
  readonly tab           = signal<AuthModalTab>('signin');
  readonly pendingAction = signal<AuthModalAction>(null);

  /** The element that triggered the modal — focus returns here on close. */
  private triggerEl: HTMLElement | null = null;

  open(action: AuthModalAction = null, tab: AuthModalTab = 'signin', trigger?: HTMLElement): void {
    this.pendingAction.set(action);
    this.tab.set(tab);
    this.triggerEl = trigger ?? null;
    this.isOpen.set(true);
  }

  setTab(tab: AuthModalTab): void {
    this.tab.set(tab);
  }

  /**
   * Close the modal and optionally return focus to the triggering element.
   */
  close(returnFocus = true): void {
    this.isOpen.set(false);
    this.pendingAction.set(null);
    if (returnFocus && this.triggerEl) {
      const el = this.triggerEl;
      this.triggerEl = null;
      // Defer so the DOM settles before re-focusing
      setTimeout(() => el.focus(), 50);
    }
  }
}
