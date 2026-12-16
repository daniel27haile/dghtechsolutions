import { Routes } from '@angular/router';
import { authGuard }     from './core/guards/auth.guard';
import { userAuthGuard } from './core/guards/user-auth.guard';
import { unsavedChangesGuard } from './core/guards/unsaved-changes.guard';
import { adminOnlyGuard, adminOrPublisherGuard, affiliateOnlyGuard } from './core/guards/admin-only.guard';

export const routes: Routes = [
  // ── Public layout ─────────────────────────────────────────────────────────
  {
    path: '',
    loadComponent: () =>
      import('./layouts/public-layout/public-layout.component').then((m) => m.PublicLayoutComponent),
    children: [
      {
        path: '',
        loadComponent: () => import('./pages/public/home/home.component').then((m) => m.HomeComponent),
        title: 'DGH Tech Solutions | Professional Web Development & Cloud Services',
      },
      // The course catalog lives in the learning hub; keep /courses links working (query params are preserved).
      { path: 'courses', pathMatch: 'full', redirectTo: 'resources' },
      {
        path: 'learn/:slug',
        canActivate: [userAuthGuard],
        loadComponent: () => import('./pages/public/learn/learn.component').then((m) => m.LearnComponent),
        title: 'Learning | DGH Tech Solutions',
      },
      {
        path: 'courses/:slug/enroll',
        loadComponent: () => import('./pages/public/enroll/enroll.component').then((m) => m.EnrollComponent),
        title: 'Enroll | DGH Tech Solutions',
      },
      {
        path: 'courses/:slug',
        loadComponent: () =>
          import('./pages/public/course-detail/course-detail.component').then((m) => m.CourseDetailComponent),
        title: 'Course | DGH Tech Solutions',
        data: { preload: true },
      },
      {
        path: 'enrollment/success',
        canActivate: [userAuthGuard],
        loadComponent: () =>
          import('./pages/public/enrollment-success/enrollment-success.component').then((m) => m.EnrollmentSuccessComponent),
        title: 'Enrollment Confirmed | DGH Tech Solutions',
      },
      {
        path: 'services',
        loadComponent: () => import('./pages/public/services/services.component').then((m) => m.ServicesComponent),
        title: 'Web Development Services | DGH Tech Solutions',
        data: { preload: true },
      },
      {
        path: 'about',
        loadComponent: () => import('./pages/public/about/about.component').then((m) => m.AboutComponent),
        title: 'About DGH Tech Solutions | Full-Stack Web Development',
        data: { preload: true },
      },
      {
        path: 'contact',
        loadComponent: () => import('./pages/public/contact/contact.component').then((m) => m.ContactComponent),
        title: 'Contact Us | DGH Tech Solutions',
        data: { preload: true },
      },
      {
        path: 'resources',
        loadComponent: () =>
          import('./pages/public/learning-hub/learning-hub.component').then((m) => m.LearningHubComponent),
        title: 'Courses & Learning Resources | DGH Tech Solutions',
        data: { preload: true },
      },
      {
        path: 'resources/:id',
        loadComponent: () =>
          import('./pages/public/resources/resource-detail/resource-detail.component').then(
            (m) => m.ResourceDetailComponent
          ),
        title: 'Resource | DGH Tech Solutions',
      },
      {
        path: 'hands-on',
        loadComponent: () =>
          import('./pages/public/hands-on/hands-on-list/hands-on-list.component').then((m) => m.HandsOnListComponent),
        title: 'Hands-on Coding Exercises | DGH Tech Solutions',
      },
      // Playground routes must come before 'hands-on/:slug'.
      {
        path: 'hands-on/playground',
        loadComponent: () =>
          import('./pages/public/hands-on/playground/playground.component').then((m) => m.PlaygroundComponent),
        title: 'Code Playground | DGH Tech Solutions',
      },
      {
        path: 'hands-on/playground/:id',
        canActivate: [userAuthGuard],
        loadComponent: () =>
          import('./pages/public/hands-on/playground/playground.component').then((m) => m.PlaygroundComponent),
        title: 'Code Playground | DGH Tech Solutions',
      },
      // Step-by-step paths (exercise folders): Easy → Medium → Advanced.
      {
        path: 'hands-on/path/:slug',
        loadComponent: () =>
          import('./pages/public/hands-on/path/path.component').then((m) => m.PathComponent),
        title: 'Hands-on | DGH Tech Solutions',
      },
      {
        path: 'hands-on/path/:slug/:level',
        loadComponent: () =>
          import('./pages/public/hands-on/path/path.component').then((m) => m.PathComponent),
        title: 'Hands-on | DGH Tech Solutions',
      },
      {
        path: 'hands-on/:slug',
        loadComponent: () =>
          import('./pages/public/hands-on/exercise/exercise.component').then((m) => m.ExerciseComponent),
        // Title is set from the exercise once it loads
        title: 'Hands-on | DGH Tech Solutions',
      },
      {
        path: 'login',
        loadComponent: () =>
          import('./pages/public/login/login.component').then((m) => m.UserLoginComponent),
        title: 'Sign In | DGH Tech Solutions',
      },
      {
        path: 'signup',
        loadComponent: () =>
          import('./pages/public/signup/signup.component').then((m) => m.UserSignupComponent),
        title: 'Create Account | DGH Tech Solutions',
      },
      // Older links (emails, bookmarks) still work: the library lives in the workspace now.
      { path: 'my-library', pathMatch: 'full', redirectTo: 'workspace/library' },
      {
        path: 'workspace',
        canActivate: [userAuthGuard],
        loadComponent: () =>
          import('./pages/public/workspace/workspace.component').then((m) => m.WorkspaceComponent),
        children: [
          { path: '', redirectTo: 'overview', pathMatch: 'full' },
          {
            path: 'overview',
            loadComponent: () =>
              import('./pages/public/workspace/workspace-overview/workspace-overview.component').then(
                (m) => m.WorkspaceOverviewComponent
              ),
            title: 'Workspace Overview | DGH Tech Solutions',
          },
          {
            path: 'courses',
            loadComponent: () =>
              import('./pages/public/workspace/workspace-courses/workspace-courses.component').then(
                (m) => m.WorkspaceCoursesComponent
              ),
            title: 'My courses | DGH Tech Solutions',
          },
          {
            path: 'library',
            loadComponent: () =>
              import('./pages/public/workspace/workspace-library/workspace-library.component').then(
                (m) => m.WorkspaceLibraryComponent
              ),
            title: 'My library | DGH Tech Solutions',
          },
          {
            path: 'tasks',
            loadComponent: () =>
              import('./pages/public/workspace/workspace-tasks/workspace-tasks.component').then(
                (m) => m.WorkspaceTasksComponent
              ),
            title: 'My tasks | DGH Tech Solutions',
          },
          {
            path: 'applications',
            loadComponent: () =>
              import('./pages/public/workspace/workspace-applications/workspace-applications.component').then(
                (m) => m.WorkspaceApplicationsComponent
              ),
            title: 'Job applications | DGH Tech Solutions',
          },
          {
            path: 'insights',
            loadComponent: () =>
              import('./pages/public/workspace/workspace-insights/workspace-insights.component').then(
                (m) => m.WorkspaceInsightsComponent
              ),
            title: 'Job search insights | DGH Tech Solutions',
          },
          {
            path: 'profile',
            loadComponent: () =>
              import('./pages/public/workspace/workspace-profile/workspace-profile.component').then(
                (m) => m.WorkspaceProfileComponent
              ),
            title: 'Profile and settings | DGH Tech Solutions',
          },
        ],
      },
      {
        path: 'payment-success',
        loadComponent: () =>
          import('./pages/public/payment-success/payment-success.component').then(
            (m) => m.PaymentSuccessComponent
          ),
        title: 'Payment Successful | DGH Tech Solutions',
      },
      {
        path: 'unsubscribe',
        loadComponent: () => import('./pages/public/unsubscribe/unsubscribe.component').then((m) => m.UnsubscribeComponent),
        title: 'Unsubscribe | DGH Tech Solutions',
      },
      {
        path: 'privacy-policy',
        loadComponent: () =>
          import('./pages/public/privacy-policy/privacy-policy.component').then((m) => m.PrivacyPolicyComponent),
        title: 'Privacy Policy | DGH Tech Solutions',
      },
      {
        path: 'terms',
        loadComponent: () => import('./pages/public/terms/terms.component').then((m) => m.TermsComponent),
        title: 'Terms of Service | DGH Tech Solutions',
      },
    ],
  },

  // ── Admin login (standalone — no layout) ──────────────────────────────────
  {
    path: 'admin/login',
    loadComponent: () => import('./pages/admin/login/login.component').then((m) => m.LoginComponent),
    title: 'Admin Login',
  },

  // ── Admin (protected) ─────────────────────────────────────────────────────
  {
    path: 'admin',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./layouts/admin-layout/admin-layout.component').then((m) => m.AdminLayoutComponent),
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      {
        path: 'dashboard',
        canActivate: [adminOnlyGuard],
        loadComponent: () => import('./pages/admin/dashboard/dashboard.component').then((m) => m.DashboardComponent),
        title: 'Dashboard | Admin',
      },

      // ── Services ──────────────────────────────────────────────────────────
      {
        path: 'services/new',
        canActivate: [adminOnlyGuard],
        loadComponent: () =>
          import('./pages/admin/services/service-form/service-form.component').then((m) => m.ServiceFormComponent),
        title: 'New service | Admin',
      },
      {
        path: 'services/edit/:id',
        canActivate: [adminOnlyGuard],
        loadComponent: () =>
          import('./pages/admin/services/service-form/service-form.component').then((m) => m.ServiceFormComponent),
        title: 'Edit service | Admin',
      },
      {
        path: 'services',
        canActivate: [adminOnlyGuard],
        loadComponent: () =>
          import('./pages/admin/services/services.component').then((m) => m.AdminServicesComponent),
        title: 'Services | Admin',
      },

      // ── Resources ─────────────────────────────────────────────────────────
      {
        path: 'resources/new',
        canActivate: [adminOrPublisherGuard],
        loadComponent: () =>
          import('./pages/admin/resources/resource-form/resource-form.component').then(
            (m) => m.ResourceFormComponent
          ),
        title: 'New study material | Admin',
      },
      {
        path: 'resources/edit/:id',
        canActivate: [adminOrPublisherGuard],
        loadComponent: () =>
          import('./pages/admin/resources/resource-form/resource-form.component').then(
            (m) => m.ResourceFormComponent
          ),
        title: 'Edit study material | Admin',
      },
      {
        path: 'resources',
        canActivate: [adminOrPublisherGuard],
        loadComponent: () =>
          import('./pages/admin/resources/resources.component').then((m) => m.AdminResourcesComponent),
        title: 'Study materials | Admin',
      },

      // ── Courses & enrollments ─────────────────────────────────────────────
      {
        path: 'courses/new',
        canActivate: [adminOnlyGuard],
        canDeactivate: [unsavedChangesGuard],
        loadComponent: () =>
          import('./pages/admin/courses/course-form/course-form.component').then((m) => m.AdminCourseFormComponent),
        title: 'New course | Admin',
      },
      {
        path: 'courses/edit/:id',
        canActivate: [adminOnlyGuard],
        canDeactivate: [unsavedChangesGuard],
        loadComponent: () =>
          import('./pages/admin/courses/course-form/course-form.component').then((m) => m.AdminCourseFormComponent),
        title: 'Edit course | Admin',
      },
      {
        path: 'courses',
        canActivate: [adminOnlyGuard],
        loadComponent: () =>
          import('./pages/admin/courses/courses.component').then((m) => m.AdminCoursesComponent),
        title: 'Courses | Admin',
      },
      {
        path: 'enrollments',
        canActivate: [adminOnlyGuard],
        loadComponent: () =>
          import('./pages/admin/courses/enrollments.component').then((m) => m.AdminEnrollmentsComponent),
        title: 'Enrollments | Admin',
      },

      // ── Hands-on exercises ────────────────────────────────────────────────
      {
        path: 'exercises/folders/new',
        canActivate: [adminOnlyGuard],
        canDeactivate: [unsavedChangesGuard],
        loadComponent: () =>
          import('./pages/admin/exercises/folder-form/folder-form.component').then((m) => m.AdminFolderFormComponent),
        title: 'New folder | Admin',
      },
      {
        path: 'exercises/folders/:id',
        canActivate: [adminOnlyGuard],
        canDeactivate: [unsavedChangesGuard],
        loadComponent: () =>
          import('./pages/admin/exercises/folder-form/folder-form.component').then((m) => m.AdminFolderFormComponent),
        title: 'Folder | Admin',
      },
      {
        path: 'exercises/new',
        canActivate: [adminOnlyGuard],
        canDeactivate: [unsavedChangesGuard],
        loadComponent: () =>
          import('./pages/admin/exercises/exercise-form/exercise-form.component').then((m) => m.AdminExerciseFormComponent),
        title: 'New exercise | Admin',
      },
      {
        path: 'exercises/edit/:id',
        canActivate: [adminOnlyGuard],
        canDeactivate: [unsavedChangesGuard],
        loadComponent: () =>
          import('./pages/admin/exercises/exercise-form/exercise-form.component').then((m) => m.AdminExerciseFormComponent),
        title: 'Edit exercise | Admin',
      },
      {
        path: 'exercises',
        canActivate: [adminOnlyGuard],
        loadComponent: () =>
          import('./pages/admin/exercises/exercises.component').then((m) => m.AdminExercisesComponent),
        title: 'Exercises | Admin',
      },

      // ── Course Progress ───────────────────────────────────────────────────
      {
        path: 'progress',
        canActivate: [adminOnlyGuard],
        loadComponent: () =>
          import('./pages/admin/progress/progress.component').then((m) => m.AdminProgressComponent),
        title: 'Course progress | Admin',
      },

      // ── Coupons ───────────────────────────────────────────────────────────
      {
        path: 'coupons',
        canActivate: [adminOrPublisherGuard],
        loadComponent: () =>
          import('./pages/admin/coupons/coupons.component').then((m) => m.AdminCouponsComponent),
        title: 'Coupons | Admin',
      },

      // ── Publishers & Payouts ──────────────────────────────────────────────
      {
        path: 'publishers',
        canActivate: [adminOnlyGuard],
        loadComponent: () =>
          import('./pages/admin/publishers/publishers.component').then((m) => m.AdminPublishersComponent),
        title: 'Publishers | Admin',
      },
      {
        path: 'affiliates/new',
        canActivate: [adminOnlyGuard],
        loadComponent: () => import('./pages/admin/affiliates/affiliate-form/affiliate-form.component').then((m) => m.AffiliateFormComponent),
        title: 'New affiliate | Admin',
      },
      {
        path: 'affiliates/:id',
        canActivate: [adminOnlyGuard],
        loadComponent: () => import('./pages/admin/affiliates/affiliate-detail/affiliate-detail.component').then((m) => m.AffiliateDetailComponent),
        title: 'Affiliate | Admin',
      },
      {
        path: 'affiliates',
        canActivate: [adminOnlyGuard],
        loadComponent: () => import('./pages/admin/affiliates/affiliates.component').then((m) => m.AffiliatesComponent),
        title: 'Affiliates | Admin',
      },
      {
        path: 'affiliate-dashboard',
        canActivate: [affiliateOnlyGuard],
        loadComponent: () => import('./pages/admin/affiliate-dashboard/affiliate-dashboard.component').then((m) => m.AffiliateDashboardComponent),
        title: 'My dashboard | Affiliate',
      },
      {
        path: 'payouts',
        canActivate: [adminOrPublisherGuard],
        loadComponent: () =>
          import('./pages/admin/payouts/payouts.component').then((m) => m.AdminPayoutsComponent),
        title: 'Payouts | Admin',
      },
      {
        path: 'publisher-dashboard',
        canActivate: [adminOrPublisherGuard],
        loadComponent: () =>
          import('./pages/admin/publisher-dashboard/publisher-dashboard.component').then(
            (m) => m.PublisherDashboardComponent
          ),
        title: 'My Dashboard | Publisher',
      },

      // ── QR Codes ──────────────────────────────────────────────────────────
      {
        path: 'qr-codes/new',
        canActivate: [adminOnlyGuard],
        loadComponent: () =>
          import('./pages/admin/qr-codes/qr-code-form/qr-code-form.component').then((m) => m.QrCodeFormComponent),
        title: 'New QR code | Admin',
      },
      {
        path: 'qr-codes/edit/:id',
        canActivate: [adminOnlyGuard],
        loadComponent: () =>
          import('./pages/admin/qr-codes/qr-code-form/qr-code-form.component').then((m) => m.QrCodeFormComponent),
        title: 'Edit QR code | Admin',
      },
      {
        path: 'qr-codes',
        canActivate: [adminOnlyGuard],
        loadComponent: () =>
          import('./pages/admin/qr-codes/qr-codes.component').then((m) => m.AdminQrCodesComponent),
        title: 'QR Codes | Admin',
      },

      // ── Other admin pages ─────────────────────────────────────────────────
      {
        path: 'site-content',
        canActivate: [adminOnlyGuard],
        loadComponent: () =>
          import('./pages/admin/site-content/site-content.component').then((m) => m.SiteContentComponent),
        title: 'Site content | Admin',
      },
      {
        path: 'messages',
        canActivate: [adminOnlyGuard],
        loadComponent: () =>
          import('./pages/admin/messages/messages.component').then((m) => m.MessagesComponent),
        title: 'Messages | Admin',
      },
      {
        path: 'announcements',
        canActivate: [adminOnlyGuard],
        loadComponent: () =>
          import('./pages/admin/announcements/announcements.component').then((m) => m.AdminAnnouncementsComponent),
        title: 'Announcements | Admin',
      },
      {
        path: 'settings',
        canActivate: [adminOnlyGuard],
        loadComponent: () =>
          import('./pages/admin/settings/settings.component').then((m) => m.AdminSettingsComponent),
        title: 'Settings | Admin',
      },
    ],
  },

  // ── Fallback — redirect unknown URLs to the public home page ─────────────
  { path: '**', redirectTo: '' },
];
