import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { Observable, Subject, of, throwError } from 'rxjs';
import { signal } from '@angular/core';
import { ContactComponent } from './contact.component';
import { ContactService } from '../../../core/services/contact.service';
import { SiteContentService } from '../../../core/services/site-content.service';
import { SettingsService } from '../../../core/services/settings.service';
import { CourseService } from '../../../core/services/course.service';
import { ServiceService } from '../../../core/services/service.service';
import { UserAuthService } from '../../../core/services/user-auth.service';

const COURSES = [{ _id: 'c1', slug: 'angular', title: 'Angular Course' }, { _id: 'c2', slug: 'aws', title: 'AWS Course' }];
const VALID = { name: 'Jordan Lee', email: 'jordan@example.com', message: 'I would like to learn more about this, please.' };

function setup(query: Record<string, string> = {}, user: { name: string; email: string } | null = null) {
  const contact = jasmine.createSpyObj<ContactService>('ContactService', ['submit']);
  TestBed.configureTestingModule({
    imports: [ContactComponent],
    providers: [
      provideRouter([]),
      { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(query) } } },
      { provide: ContactService, useValue: contact },
      { provide: SiteContentService, useValue: { getByKey: () => of({ success: true, data: null }) } },
      { provide: SettingsService, useValue: { get: () => of({ success: true, data: null }), latest$: of({ email: 'hello@dgh.test', phone: '', location: '' }) } },
      { provide: CourseService, useValue: { list: () => of({ success: true, data: COURSES }) } },
      { provide: ServiceService, useValue: { getActive: () => of({ success: true, data: [{ title: 'Starter Website Package' }] }) } },
      { provide: UserAuthService, useValue: { currentUser: signal(user), isLoggedIn: signal(!!user) } },
    ],
  });
  const fixture: ComponentFixture<ContactComponent> = TestBed.createComponent(ContactComponent);
  fixture.detectChanges();
  return { fixture, cmp: fixture.componentInstance, contact };
}

describe('ContactComponent', () => {
  it('requires different fields depending on the inquiry type', () => {
    const { cmp } = setup();
    const f = cmp.form;
    f.patchValue(VALID);
    expect(f.valid).toBeTrue(); // general: no extra fields

    f.controls.inquiryType.setValue('project');
    expect(f.controls.details.controls.service.hasError('required')).toBeTrue();
    f.controls.inquiryType.setValue('training');
    expect(f.controls.company.hasError('required')).toBeTrue();
    expect(f.controls.details.controls.teamSize.hasError('required')).toBeTrue();
    expect(f.controls.details.controls.service.valid).toBeTrue();
    f.controls.inquiryType.setValue('support');
    expect(f.controls.details.controls.supportTopic.hasError('required')).toBeTrue();
    expect(f.controls.company.valid).toBeTrue();
  });

  it('prefills type, course and waitlist intent from links', () => {
    const { cmp } = setup({ type: 'course', course: 'aws', intent: 'waitlist' });
    expect(cmp.form.controls.inquiryType.value).toBe('course');
    expect(cmp.form.controls.details.controls.courseId.value).toBe('c2');
    expect(cmp.form.controls.details.controls.courseFormat.value).toBe('Live online');
    expect(cmp.form.controls.message.value).toContain('waitlist');
  });

  it('maps service links and legacy free-text types', () => {
    expect(setup({ type: 'project', service: 'ai' }).cmp.form.controls.details.controls.service.value).toBe('AI assistant integration');
    TestBed.resetTestingModule();
    expect(setup({ type: 'Team Training' }).cmp.form.controls.inquiryType.value).toBe('training');
    TestBed.resetTestingModule();
    const legacy = setup({ subject: 'Live class waitlist: Angular Course' }).cmp;
    expect(legacy.form.controls.inquiryType.value).toBe('course');
  });

  it('offers shared service lines plus admin packages', () => {
    const { cmp } = setup();
    const opts = cmp.serviceOptions();
    expect(opts).toContain('Websites & web applications');
    expect(opts).toContain('Starter Website Package');
    expect(opts).not.toContain('Team training'); // training has its own inquiry type
    expect(opts[opts.length - 1]).toBe('Not sure yet');
  });

  it('prefills name and email for signed-in users (editable)', () => {
    const { cmp } = setup({}, { name: 'Sam Rivera', email: 'sam@example.com' });
    expect(cmp.form.controls.name.value).toBe('Sam Rivera');
    expect(cmp.form.controls.email.value).toBe('sam@example.com');
    cmp.form.controls.name.setValue('Samuel Rivera');
    expect(cmp.form.controls.name.value).toBe('Samuel Rivera');
  });

  it('does not submit an invalid form and shows errors', () => {
    const { cmp, contact } = setup();
    cmp.submit();
    expect(contact.submit).not.toHaveBeenCalled();
    expect(cmp.error('name', 'Name')).toBe('Name is required.');
  });

  it('sends only the details relevant to the chosen type', () => {
    const { cmp, contact } = setup();
    contact.submit.and.returnValue(of({ success: true, message: 'ok', id: 'abc123def456' }));
    cmp.form.patchValue({ ...VALID, inquiryType: 'support', phone: '555 123 4567', company: 'Ignored Inc',
      details: { supportTopic: 'Course access', service: 'stale value', budget: '$25,000+' } });
    cmp.submit();
    const payload = contact.submit.calls.mostRecent().args[0];
    expect(payload.inquiryType).toBe('support');
    expect(payload.details).toEqual({ supportTopic: 'Course access' });
    expect(payload.phone).toBe('');   // phone/company are not shown for support
    expect(payload.company).toBe('');
    expect(cmp.success()?.id).toBe('DEF456');
  });

  it('moves focus to the confirmation heading after a successful send', () => {
    const { fixture, cmp, contact } = setup();
    contact.submit.and.returnValue(of({ success: true, message: 'ok', id: 'abc123def456' }));
    cmp.form.patchValue(VALID);
    cmp.submit();
    fixture.detectChanges();
    const h2: HTMLElement = fixture.nativeElement.querySelector('.ct-done h2');
    expect(h2).toBeTruthy();
    expect(document.activeElement).toBe(h2);
  });

  it('prevents duplicate submissions while a request is in flight', () => {
    const { cmp, contact } = setup();
    const pending = new Subject<{ success: boolean; message: string }>();
    contact.submit.and.returnValue(pending as Observable<{ success: boolean; message: string }>);
    cmp.form.patchValue(VALID);
    cmp.submit();
    cmp.submit();
    expect(contact.submit).toHaveBeenCalledTimes(1);
    expect(cmp.submitting()).toBeTrue();
    pending.next({ success: true, message: 'ok' }); pending.complete();
    expect(cmp.submitting()).toBeFalse();
  });

  it('maps server field errors inline and keeps entered data', fakeAsync(() => {
    const { cmp, contact } = setup();
    contact.submit.and.returnValue(throwError(() => new HttpErrorResponse({
      status: 400, error: { message: 'Please correct the highlighted fields.', errors: [{ path: 'details.courseId', msg: 'That course is no longer available.' }] },
    })));
    cmp.form.patchValue({ ...VALID, inquiryType: 'course', details: { courseId: 'c1' } });
    cmp.submit();
    tick();
    expect(cmp.error('details.courseId', 'Course')).toBe('That course is no longer available.');
    expect(cmp.form.controls.message.value).toBe(VALID.message);
    expect(cmp.success()).toBeNull();
  }));

  it('shows a helpful message for network failures and rate limiting', () => {
    const { cmp, contact } = setup();
    cmp.form.patchValue(VALID);
    contact.submit.and.returnValue(throwError(() => new HttpErrorResponse({ status: 0 })));
    cmp.submit();
    expect(cmp.errorMsg()).toContain('could not reach the server');
    contact.submit.and.returnValue(throwError(() => new HttpErrorResponse({ status: 429 })));
    cmp.submit();
    expect(cmp.errorMsg()).toContain('several messages recently');
  });
});
