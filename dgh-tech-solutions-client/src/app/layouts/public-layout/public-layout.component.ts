import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { NavbarComponent }       from '../../shared/components/navbar/navbar.component';
import { FooterComponent }       from '../../shared/components/footer/footer.component';
import { ToastComponent }        from '../../shared/components/toast/toast.component';
import { CartDrawerComponent }   from '../../shared/components/cart-drawer/cart-drawer.component';
import { AuthModalComponent }    from '../../shared/components/auth-modal/auth-modal.component';
import { SignupNudgeComponent }  from '../../shared/components/signup-nudge/signup-nudge.component';

@Component({
  selector: 'app-public-layout',
  standalone: true,
  imports: [RouterOutlet, NavbarComponent, FooterComponent, ToastComponent, CartDrawerComponent, AuthModalComponent, SignupNudgeComponent],
  template: `
    <a class="skip-link" href="#main-content">Skip to main content</a>
    <app-navbar />
    <main id="main-content">
      <router-outlet />
    </main>
    <app-footer />
    <app-toast />
    <app-cart-drawer />
    <app-auth-modal />
    <app-signup-nudge />
  `,
  styles: [`
    :host { display: block; }
    /* Keep the footer below the fold while route chunks and data load: a footer that shows and is
       then pushed down counts as layout shift. --header-h follows the header at each screen size. */
    main { min-height: calc(100vh - var(--header-h)); }
  `],
})
export class PublicLayoutComponent {}
