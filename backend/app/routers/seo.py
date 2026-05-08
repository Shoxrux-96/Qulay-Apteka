from datetime import date
from fastapi import APIRouter
from fastapi.responses import Response

router = APIRouter(tags=["seo"])

DOMAIN = "https://qulay-apteka.uz"
TODAY = date.today().isoformat()


@router.get("/sitemap.xml", response_class=Response)
async def sitemap():
    xml = f"""<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:xhtml="http://www.w3.org/1999/xhtml">

  <url>
    <loc>{DOMAIN}/</loc>
    <lastmod>{TODAY}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>1.0</priority>
  </url>

  <url>
    <loc>{DOMAIN}/landing</loc>
    <lastmod>{TODAY}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.9</priority>
  </url>

  <url>
    <loc>{DOMAIN}/auth</loc>
    <lastmod>{TODAY}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.5</priority>
  </url>
  
  <!-- Dynamic product URLs can be injected here -->

</urlset>"""
    return Response(content=xml, media_type="application/xml")


@router.get("/robots.txt", response_class=Response)
async def robots():
    content = f"""User-agent: *
Allow: /
Disallow: /dashboard
Disallow: /pos
Disallow: /sales
Disallow: /medicines
Disallow: /inventory
Disallow: /branches
Disallow: /debts
Disallow: /marketplace
Disallow: /orders
Disallow: /campaigns
Disallow: /subscription
Disallow: /users
Disallow: /reports
Disallow: /owner/
Disallow: /factory/
Disallow: /auth
Disallow: /blocked
Disallow: /api/
Disallow: /search?*

Sitemap: {DOMAIN}/sitemap.xml
"""
    return Response(content=content, media_type="text/plain")
