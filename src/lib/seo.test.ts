import { describe, expect, it } from 'vitest';
import { isProductionHost, robotsTxt, sitemapXml } from './seo';

describe('robots.txt and sitemap', () => {
  it('knows the production host, with or without www and a port', () => {
    expect(isProductionHost('qipu.com.ar')).toBe(true);
    expect(isProductionHost('www.qipu.com.ar')).toBe(true);
    expect(isProductionHost('QIPU.com.ar:443')).toBe(true);
    expect(isProductionHost('develop--qipu.netlify.app')).toBe(false);
    expect(isProductionHost(null)).toBe(false);
  });

  it('keeps private pages out on production and points to the sitemap', () => {
    const txt = robotsTxt('qipu.com.ar');
    expect(txt).toContain('Disallow: /library');
    expect(txt).toContain('Disallow: /item\n');
    expect(txt).toContain('Disallow: /admin');
    expect(txt).not.toContain('Disallow: /\n');
    expect(txt).toContain('Sitemap: https://qipu.com.ar/sitemap.xml');
  });

  it('keeps staging and previews out entirely', () => {
    expect(robotsTxt('develop--qipu.netlify.app')).toBe('User-agent: *\nDisallow: /\n');
  });

  it('lists the public pages on production only', () => {
    const xml = sitemapXml('qipu.com.ar');
    expect(xml).toContain('<loc>https://qipu.com.ar/</loc>');
    expect(xml).toContain('<loc>https://qipu.com.ar/guide</loc>');
    expect(xml).toContain('<loc>https://qipu.com.ar/privacy</loc>');
    expect(xml).not.toContain('/library');
    expect(sitemapXml('localhost:3000')).not.toContain('<url>');
  });
});
