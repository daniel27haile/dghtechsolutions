import { pdfEmbedUrl } from './resource-detail.component';

describe('pdfEmbedUrl', () => {
  const origin = 'https://dghtechsolutions.com';

  it('accepts https links and hides the viewer toolbar', () => {
    expect(pdfEmbedUrl('https://bucket.s3.amazonaws.com/a.pdf?X-Amz-Signature=1', origin))
      .toBe('https://bucket.s3.amazonaws.com/a.pdf?X-Amz-Signature=1#toolbar=0&navpanes=0');
  });

  it("accepts the site's own paths", () => {
    expect(pdfEmbedUrl('/api/upload/files/guide.pdf', origin)).toBe(`${origin}/api/upload/files/guide.pdf#toolbar=0&navpanes=0`);
  });

  it('allows plain http only for localhost (local development storage)', () => {
    expect(pdfEmbedUrl('http://localhost:4569/bucket/pdfs/a.pdf', origin)).toContain('http://localhost:4569/');
    expect(pdfEmbedUrl('http://127.0.0.1:9000/b/a.pdf', origin)).not.toBeNull();
  });

  it('rejects anything that is not https or same-site', () => {
    expect(pdfEmbedUrl('javascript:alert(1)', origin)).toBeNull();
    expect(pdfEmbedUrl('http://evil.example/a.pdf', origin)).toBeNull();
    expect(pdfEmbedUrl('data:application/pdf;base64,AAAA', origin)).toBeNull();
    expect(pdfEmbedUrl('', origin)).toBeNull();
    expect(pdfEmbedUrl(undefined, origin)).toBeNull();
  });
});
