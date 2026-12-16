import {
  Component, inject, signal, effect, HostListener, ElementRef, ViewChild,
  OnDestroy, ChangeDetectionStrategy,
} from '@angular/core';
import { ReactiveFormsModule, FormBuilder, Validators, AbstractControl } from '@angular/forms';
import { AuthModalService } from '../../../core/services/auth-modal.service';
import { UserAuthService }  from '../../../core/services/user-auth.service';
import { CartService }      from '../../../core/services/cart.service';
import { ToastService }     from '../../../core/services/toast.service';

import { IconComponent } from '../icon/icon.component';
@Component({
  selector: 'app-auth-modal',
  standalone: true,
  imports: [IconComponent, ReactiveFormsModule],
  templateUrl: './auth-modal.component.html',
  styleUrls: ['./auth-modal.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuthModalComponent implements OnDestroy {
  readonly authModalSvc = inject(AuthModalService);
  private userAuth      = inject(UserAuthService);
  private cartSvc       = inject(CartService);
  private toastSvc      = inject(ToastService);
  private fb            = inject(FormBuilder);

  @ViewChild('dialogEl') dialogEl!: ElementRef<HTMLElement>;

  loginForm = this.fb.group({
    email:    ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
  });

  signupForm = this.fb.group({
    name:     ['', [Validators.required, Validators.minLength(2)]],
    email:    ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8)]],
    announcements: [false],
  });

  loadingLogin  = signal(false);
  loadingSignup = signal(false);
  merging       = signal(false);
  loginError    = signal('');
  signupError   = signal('');

  constructor() {
    effect(() => {
      if (this.authModalSvc.isOpen()) {
        document.body.style.overflow = 'hidden';
        // Focus first input after DOM settles
        setTimeout(() => this.focusFirst(), 60);
      } else {
        document.body.style.overflow = '';
        this.resetForms();
      }
    }, { allowSignalWrites: true });
  }

  ngOnDestroy(): void {
    document.body.style.overflow = '';
  }

  // ── Tab switching ────────────────────────────────────────────────────────────

  switchTab(tab: 'signin' | 'signup'): void {
    // Preserve email across tabs
    const fromLogin  = this.loginForm.get('email')!.value  ?? '';
    const fromSignup = this.signupForm.get('email')!.value ?? '';

    if (tab === 'signup' && fromLogin) {
      this.signupForm.get('email')!.setValue(fromLogin);
    } else if (tab === 'signin' && fromSignup) {
      this.loginForm.get('email')!.setValue(fromSignup);
    }

    this.authModalSvc.setTab(tab);
    this.loginError.set('');
    this.signupError.set('');
    setTimeout(() => this.focusFirst(), 40);
  }

  // ── Form submission ──────────────────────────────────────────────────────────

  submitLogin(): void {
    if (this.loginForm.invalid) { this.loginForm.markAllAsTouched(); return; }
    this.loadingLogin.set(true);
    this.loginError.set('');
    const { email, password } = this.loginForm.value;
    this.userAuth.login(email!, password!).subscribe({
      next: () => this.afterAuthSuccess(),
      error: (e: { error?: { message?: string } }) => {
        this.loginError.set(e?.error?.message || 'Login failed. Please try again.');
        this.loadingLogin.set(false);
      },
    });
  }

  submitSignup(): void {
    if (this.signupForm.invalid) { this.signupForm.markAllAsTouched(); return; }
    this.loadingSignup.set(true);
    this.signupError.set('');
    const { name, email, password, announcements } = this.signupForm.value;
    this.userAuth.register(name!, email!, password!, !!announcements).subscribe({
      next: () => this.afterAuthSuccess(),
      error: (e: { error?: { message?: string } }) => {
        this.signupError.set(e?.error?.message || 'Registration failed. Please try again.');
        this.loadingSignup.set(false);
      },
    });
  }

  // ── Post-auth flow ───────────────────────────────────────────────────────────

  private afterAuthSuccess(): void {
    this.merging.set(true);
    this.cartSvc.mergeGuestCartAndReport().subscribe(({ removedOwned }) => {
      this.cartSvc.load();
      this.merging.set(false);

      if (removedOwned.length) {
        const names = removedOwned.join(', ');
        this.toastSvc.show(
          `You already own: ${names}. ${removedOwned.length === 1 ? 'It was' : 'They were'} not added to your cart again.`,
          'info',
        );
      }

      const pending = this.authModalSvc.pendingAction();
      if (pending === 'checkout') {
        this.authModalSvc.close(false);
        this.runCheckout();
      } else {
        this.authModalSvc.close();
      }
    });
  }

  private runCheckout(): void {
    this.cartSvc.stripeCartCheckout().subscribe({
      next: (res) => {
        if (res.data?.free) {
          this.toastSvc.show('Resources unlocked — enjoy!');
          this.cartSvc.load();
        } else if (res.data?.url) {
          window.location.href = res.data.url;
        }
      },
      error: (e: { error?: { message?: string } }) => {
        this.toastSvc.show(e?.error?.message || 'Checkout failed. Please try again.', 'error');
        // Re-open cart drawer so user can retry
        this.cartSvc.openDrawer();
      },
    });
  }

  // ── Backdrop / keyboard ──────────────────────────────────────────────────────

  onBackdropClick(event: MouseEvent): void {
    if (!this.merging() && event.target === event.currentTarget) {
      this.authModalSvc.close();
    }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.authModalSvc.isOpen() && !this.merging()) {
      this.authModalSvc.close();
    }
  }

  @HostListener('keydown', ['$event'])
  onKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Tab' || !this.authModalSvc.isOpen()) return;
    const el = this.dialogEl?.nativeElement;
    if (!el) return;

    const focusable = Array.from(
      el.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )
    ).filter(e => !e.closest('[hidden]'));

    if (!focusable.length) return;
    const first = focusable[0];
    const last  = focusable[focusable.length - 1];

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  // ── Helpers ──────────────────────────────────────────────────────────────────

  ctrl(form: 'login' | 'signup', name: string): AbstractControl {
    if (form === 'login') return this.loginForm.get(name)!;
    return this.signupForm.get(name)!;
  }

  private focusFirst(): void {
    const el = this.dialogEl?.nativeElement;
    if (!el) return;
    const first = el.querySelector<HTMLElement>('input:not([disabled])');
    first?.focus();
  }

  private resetForms(): void {
    this.loginForm.reset();
    this.signupForm.reset();
    this.loginError.set('');
    this.signupError.set('');
    this.loadingLogin.set(false);
    this.loadingSignup.set(false);
    this.merging.set(false);
  }
}
