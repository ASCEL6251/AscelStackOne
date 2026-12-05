import { useMemo, useState } from 'react';
import { ExternalLink, FilePlus2, Globe, Plus, Trash2 } from 'lucide-react';
import { fmtDate } from '../format';
import { useRecords } from '../workspace';
import { Badge, Button, Card, DataTable, EmptyState, Field, Modal, PageHeader, Select, Tabs, Toggle, toast } from '../ui';

/**
 * Website control for ascelstack.com. Pages, posts and the public `site.*` settings live in Supabase and are served
 * to the public site by the API's /public/v1 routes. Only published records (and settings marked public) ever leave
 * the API. Services shown on the site are published from the service catalogue.
 */
const blockTypes = ['hero', 'text', 'features', 'services', 'testimonials', 'faq', 'cta', 'image', 'stats', 'contact'] as const;
type BlockType = (typeof blockTypes)[number];
type Block = { type: BlockType; data: { heading?: string; body?: string; items?: string[]; image?: string; link?: string; linkLabel?: string } };
type Seo = { title?: string; description?: string; image?: string };
type SitePage = { id: string; rev?: number; slug: string; title: string; summary: string | null; body: Block[]; seo: Seo; published: boolean; updatedAt?: string };
type SitePost = { id: string; rev?: number; slug: string; title: string; excerpt: string | null; body: string; coverUrl: string | null; tags: string[]; published: boolean; author?: string | null; updatedAt?: string };
type Setting = { id: string; rev?: number; key: string; value: Record<string, unknown>; public: boolean };

const now = new Date().toISOString();
const samplePages: SitePage[] = [
  { id: 'p-home', rev: 1, slug: 'home', title: 'Home', summary: 'Software, websites and growth marketing for Indian businesses.', published: true, updatedAt: now, seo: { title: 'AscelStack — software & growth', description: 'Custom software, websites and marketing from Kolkata.' },
    body: [{ type: 'hero', data: { heading: 'Build, launch and grow with AscelStack', body: 'Custom software, websites and growth marketing.', link: '/contact', linkLabel: 'Talk to us' } }, { type: 'services', data: { heading: 'What we do' } }, { type: 'contact', data: { heading: 'Start a project' } }] },
  { id: 'p-about', rev: 1, slug: 'about', title: 'About', summary: 'Who we are.', published: false, updatedAt: now, seo: {}, body: [{ type: 'text', data: { heading: 'Our story', body: 'Founded in Kolkata by five partners.' } }] },
];
const samplePosts: SitePost[] = [
  { id: 'b-1', rev: 1, slug: 'choosing-a-billing-system', title: 'Choosing a billing system for a growing restaurant', excerpt: 'What to look for before you switch.', body: 'Draft…', coverUrl: null, tags: ['restaurants', 'billing'], published: false, author: 'Kabir Sen', updatedAt: now },
];
const sampleSettings: Setting[] = [{ id: 's-site', rev: 1, key: 'site.general', public: true, value: { siteName: 'AscelStack', tagline: '', contactEmail: null, contactPhone: null } }];

const slugOf = (value: string) => value.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);
const optional = (value: string) => (value.trim() ? value.trim() : null);

export function Website() {
  const [tab, setTab] = useState<'Pages' | 'Posts' | 'Site details'>('Pages');
  const pages = useRecords<SitePage>('site_pages', samplePages);
  const posts = useRecords<SitePost>('site_posts', samplePosts);
  const settings = useRecords<Setting>('settings', sampleSettings);
  const [page, setPage] = useState<SitePage | 'new' | null>(null);
  const [post, setPost] = useState<SitePost | 'new' | null>(null);
  return <div className="page">
    <PageHeader eyebrow="GROWTH" title="Website" subtitle="Content for ascelstack.com · only published items are visible to the public"
      actions={<>
        <Button icon={ExternalLink} onClick={() => window.open('https://ascelstack.com', '_blank', 'noopener')}>Open site</Button>
        {tab === 'Pages' && <Button icon={FilePlus2} variant="primary" onClick={() => setPage('new')}>New page</Button>}
        {tab === 'Posts' && <Button icon={FilePlus2} variant="primary" onClick={() => setPost('new')}>New post</Button>}
      </>} />
    <Tabs tabs={[{ key: 'Pages', label: 'Pages', count: pages.rows.length }, { key: 'Posts', label: 'Blog posts', count: posts.rows.length }, { key: 'Site details', label: 'Site details' }] as const} value={tab} onChange={setTab} />
    {tab === 'Pages' && <Card flush>{pages.error ? <EmptyState title="Pages could not load" body={pages.error} action={<Button onClick={() => void pages.reload()}>Try again</Button>} />
      : <DataTable rows={pages.rows} onRowClick={setPage} empty={<EmptyState icon={Globe} title={pages.loading ? 'Loading pages…' : 'No pages yet'} />} columns={[
        { key: 't', header: 'Page', render: (p) => <span className="cell-main"><b>{p.title}</b><small>/{p.slug === 'home' ? '' : p.slug}</small></span> },
        { key: 'b', header: 'Sections', render: (p) => p.body.length, align: 'right' },
        { key: 's', header: 'Status', render: (p) => <Badge tone={p.published ? 'green' : 'amber'}>{p.published ? 'Published' : 'Draft'}</Badge> },
        { key: 'u', header: 'Updated', render: (p) => (p.updatedAt ? fmtDate(p.updatedAt.slice(0, 10)) : '—'), align: 'right' },
      ]} />}</Card>}
    {tab === 'Posts' && <Card flush>{posts.error ? <EmptyState title="Posts could not load" body={posts.error} action={<Button onClick={() => void posts.reload()}>Try again</Button>} />
      : <DataTable rows={posts.rows} onRowClick={setPost} empty={<EmptyState icon={Globe} title={posts.loading ? 'Loading posts…' : 'No posts yet'} />} columns={[
        { key: 't', header: 'Post', render: (p) => <span className="cell-main"><b>{p.title}</b><small>/blog/{p.slug}</small></span> },
        { key: 'a', header: 'Author', render: (p) => p.author ?? '—' },
        { key: 'g', header: 'Tags', render: (p) => <span className="muted">{p.tags.join(', ')}</span> },
        { key: 's', header: 'Status', render: (p) => <Badge tone={p.published ? 'green' : 'amber'}>{p.published ? 'Published' : 'Draft'}</Badge> },
      ]} />}</Card>}
    {tab === 'Site details' && <SiteDetails settings={settings} />}
    {page && <PageEditor page={page === 'new' ? null : page} onClose={() => setPage(null)} records={pages} />}
    {post && <PostEditor post={post === 'new' ? null : post} onClose={() => setPost(null)} records={posts} />}
  </div>;
}

function SiteDetails({ settings }: { settings: ReturnType<typeof useRecords<Setting>> }) {
  const row = settings.rows.find((s) => s.key === 'site.general');
  const value = row?.value ?? {};
  const [f, setF] = useState(() => ({ siteName: String(value.siteName ?? ''), tagline: String(value.tagline ?? ''), contactEmail: String(value.contactEmail ?? ''), contactPhone: String(value.contactPhone ?? '') }));
  const [synced, setSynced] = useState(row?.rev);
  if (row && row.rev !== synced) {
    setSynced(row.rev);
    setF({ siteName: String(row.value.siteName ?? ''), tagline: String(row.value.tagline ?? ''), contactEmail: String(row.value.contactEmail ?? ''), contactPhone: String(row.value.contactPhone ?? '') });
  }
  if (settings.error) return <Card><EmptyState title="Site details are founder-only" body={settings.error} /></Card>;
  const valid = f.siteName.trim() && (!f.contactEmail || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.contactEmail));
  async function save() {
    const data = { value: { siteName: f.siteName.trim(), tagline: f.tagline.trim(), contactEmail: optional(f.contactEmail), contactPhone: optional(f.contactPhone) } };
    const saved = row ? await settings.update(row, data) : await settings.create({ key: 'site.general', public: true, ...data });
    if (saved) toast('Site details saved — the public site shows them within about 5 minutes');
  }
  return <Card title="Site details" subtitle="Public settings served to ascelstack.com">
    <div className="form-grid">
      <Field label="Site name *"><input className="input" value={f.siteName} onChange={(e) => setF({ ...f, siteName: e.target.value })} /></Field>
      <Field label="Tagline"><input className="input" value={f.tagline} maxLength={160} onChange={(e) => setF({ ...f, tagline: e.target.value })} /></Field>
      <Field label="Contact email"><input className="input" type="email" value={f.contactEmail} onChange={(e) => setF({ ...f, contactEmail: e.target.value })} /></Field>
      <Field label="Contact phone"><input className="input" value={f.contactPhone} onChange={(e) => setF({ ...f, contactPhone: e.target.value })} /></Field>
    </div>
    <div className="row gap-8 mt-12"><Button variant="primary" disabled={!valid} onClick={() => void save()}>Save site details</Button></div>
    <p className="hint mt-12">Enquiries from the site’s contact form arrive in the CRM as new leads with source “Website form”.</p>
  </Card>;
}

function PageEditor({ page, onClose, records }: { page: SitePage | null; onClose: () => void; records: ReturnType<typeof useRecords<SitePage>> }) {
  const [f, setF] = useState(() => ({
    title: page?.title ?? '', slug: page?.slug ?? '', summary: page?.summary ?? '', published: page?.published ?? false,
    seoTitle: page?.seo.title ?? '', seoDescription: page?.seo.description ?? '', seoImage: page?.seo.image ?? '',
    body: page?.body ?? [{ type: 'hero', data: { heading: '' } }] as Block[],
  }));
  const [confirm, setConfirm] = useState(false);
  const slug = f.slug || slugOf(f.title);
  const valid = f.title.trim() && /^[a-z0-9]+(-[a-z0-9]+)*(\/[a-z0-9]+(-[a-z0-9]+)*)*$/.test(slug) && (!f.seoImage || f.seoImage.startsWith('https://'))
    && f.body.every((b) => !b.data.image || b.data.image.startsWith('https://'));
  const setBlock = (i: number, next: Block) => setF({ ...f, body: f.body.map((b, j) => (j === i ? next : b)) });
  const move = (i: number, d: -1 | 1) => { const body = [...f.body]; const [b] = body.splice(i, 1); body.splice(i + d, 0, b); setF({ ...f, body }); };
  async function save() {
    const seo: Seo = {};
    if (f.seoTitle.trim()) seo.title = f.seoTitle.trim();
    if (f.seoDescription.trim()) seo.description = f.seoDescription.trim();
    if (f.seoImage.trim()) seo.image = f.seoImage.trim();
    const body = f.body.map((b) => ({ type: b.type, data: Object.fromEntries(Object.entries(b.data).filter(([, v]) => (Array.isArray(v) ? v.length : v))) }));
    const data = { title: f.title.trim(), slug, summary: optional(f.summary), published: f.published, seo, body };
    const saved = page ? await records.update(page, data) : await records.create(data);
    if (saved) { toast(f.published ? 'Page saved and published' : 'Draft saved'); onClose(); }
  }
  async function remove() { if (page && await records.remove(page)) { toast('Page deleted'); onClose(); } }
  return <Modal wide open onClose={onClose} title={page ? `Edit page · ${page.title}` : 'New page'} footer={<>
    {page && <Button variant="danger" icon={Trash2} onClick={() => (confirm ? void remove() : setConfirm(true))}>{confirm ? 'Confirm delete' : 'Delete'}</Button>}
    <Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!valid} onClick={() => void save()}>{f.published ? 'Save & publish' : 'Save draft'}</Button></>}>
    <div className="form-grid">
      <Field label="Title *"><input className="input" value={f.title} maxLength={160} onChange={(e) => setF({ ...f, title: e.target.value })} autoFocus /></Field>
      <Field label="URL path" hint={`ascelstack.com/${slug === 'home' ? '' : slug}`}><input className="input" value={f.slug} placeholder={slugOf(f.title)} onChange={(e) => setF({ ...f, slug: e.target.value.toLowerCase() })} /></Field>
      <Field label="Summary" wide><input className="input" value={f.summary} maxLength={500} onChange={(e) => setF({ ...f, summary: e.target.value })} /></Field>
      <Field label="SEO title"><input className="input" value={f.seoTitle} maxLength={70} onChange={(e) => setF({ ...f, seoTitle: e.target.value })} /></Field>
      <Field label="Share image (https)"><input className="input" value={f.seoImage} onChange={(e) => setF({ ...f, seoImage: e.target.value })} /></Field>
      <Field label="SEO description" wide><input className="input" value={f.seoDescription} maxLength={170} onChange={(e) => setF({ ...f, seoDescription: e.target.value })} /></Field>
    </div>
    <h4 className="mt-12">Sections</h4>
    {f.body.map((b, i) => <div key={i} className="block-editor card pad mt-8">
      <div className="row gap-8 between">
        <Select label="Section type" value={b.type} onChange={(v) => setBlock(i, { ...b, type: v as BlockType })} options={blockTypes.map((t) => ({ value: t, label: t[0].toUpperCase() + t.slice(1) }))} />
        <span className="row gap-4">
          <Button size="sm" variant="ghost" disabled={i === 0} onClick={() => move(i, -1)}>Up</Button>
          <Button size="sm" variant="ghost" disabled={i === f.body.length - 1} onClick={() => move(i, 1)}>Down</Button>
          <Button size="sm" variant="ghost" icon={Trash2} onClick={() => setF({ ...f, body: f.body.filter((_, j) => j !== i) })} aria-label="Remove section" />
        </span>
      </div>
      <div className="form-grid mt-8">
        <Field label="Heading"><input className="input" value={b.data.heading ?? ''} maxLength={200} onChange={(e) => setBlock(i, { ...b, data: { ...b.data, heading: e.target.value } })} /></Field>
        {['hero', 'cta', 'image'].includes(b.type) && <Field label="Image URL (https)"><input className="input" value={b.data.image ?? ''} onChange={(e) => setBlock(i, { ...b, data: { ...b.data, image: e.target.value } })} /></Field>}
        <Field label="Text" wide><textarea className="input" rows={3} value={b.data.body ?? ''} maxLength={5000} onChange={(e) => setBlock(i, { ...b, data: { ...b.data, body: e.target.value } })} /></Field>
        {['features', 'testimonials', 'faq', 'stats'].includes(b.type) && <Field label="Items" hint="One per line. For FAQ use “Question | Answer”." wide>
          <textarea className="input" rows={4} value={(b.data.items ?? []).join('\n')} onChange={(e) => setBlock(i, { ...b, data: { ...b.data, items: e.target.value.split('\n').slice(0, 30) } })} /></Field>}
        {['hero', 'cta'].includes(b.type) && <>
          <Field label="Button label"><input className="input" value={b.data.linkLabel ?? ''} maxLength={40} onChange={(e) => setBlock(i, { ...b, data: { ...b.data, linkLabel: e.target.value } })} /></Field>
          <Field label="Button link"><input className="input" value={b.data.link ?? ''} placeholder="/contact" onChange={(e) => setBlock(i, { ...b, data: { ...b.data, link: e.target.value } })} /></Field>
        </>}
      </div>
    </div>)}
    <div className="row gap-8 mt-8 between">
      <Button size="sm" icon={Plus} disabled={f.body.length >= 100} onClick={() => setF({ ...f, body: [...f.body, { type: 'text', data: {} }] })}>Add section</Button>
      <Toggle label="Published" checked={f.published} onChange={(v) => setF({ ...f, published: v })} />
    </div>
  </Modal>;
}

function PostEditor({ post, onClose, records }: { post: SitePost | null; onClose: () => void; records: ReturnType<typeof useRecords<SitePost>> }) {
  const [f, setF] = useState(() => ({ title: post?.title ?? '', slug: post?.slug ?? '', excerpt: post?.excerpt ?? '', body: post?.body ?? '', coverUrl: post?.coverUrl ?? '', tags: (post?.tags ?? []).join(', '), published: post?.published ?? false }));
  const [confirm, setConfirm] = useState(false);
  const slug = f.slug || slugOf(f.title);
  const tags = useMemo(() => [...new Set(f.tags.split(',').map((t) => t.trim().toLowerCase()).filter(Boolean))].slice(0, 12), [f.tags]);
  const valid = f.title.trim() && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) && (!f.coverUrl || f.coverUrl.startsWith('https://')) && tags.every((t) => t.length <= 40);
  async function save() {
    const data = { title: f.title.trim(), slug, excerpt: optional(f.excerpt), body: f.body, coverUrl: optional(f.coverUrl), tags, published: f.published };
    const saved = post ? await records.update(post, data) : await records.create(data, { author: null });
    if (saved) { toast(f.published ? 'Post published' : 'Draft saved'); onClose(); }
  }
  async function remove() { if (post && await records.remove(post)) { toast('Post deleted'); onClose(); } }
  return <Modal wide open onClose={onClose} title={post ? `Edit post · ${post.title}` : 'New blog post'} footer={<>
    {post && <Button variant="danger" icon={Trash2} onClick={() => (confirm ? void remove() : setConfirm(true))}>{confirm ? 'Confirm delete' : 'Delete'}</Button>}
    <Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!valid} onClick={() => void save()}>{f.published ? 'Save & publish' : 'Save draft'}</Button></>}>
    <div className="form-grid">
      <Field label="Title *"><input className="input" value={f.title} maxLength={200} onChange={(e) => setF({ ...f, title: e.target.value })} autoFocus /></Field>
      <Field label="URL slug" hint={`ascelstack.com/blog/${slug}`}><input className="input" value={f.slug} placeholder={slugOf(f.title)} onChange={(e) => setF({ ...f, slug: e.target.value.toLowerCase() })} /></Field>
      <Field label="Excerpt" wide><input className="input" value={f.excerpt} maxLength={500} onChange={(e) => setF({ ...f, excerpt: e.target.value })} /></Field>
      <Field label="Cover image (https)"><input className="input" value={f.coverUrl} onChange={(e) => setF({ ...f, coverUrl: e.target.value })} /></Field>
      <Field label="Tags" hint="Comma separated"><input className="input" value={f.tags} onChange={(e) => setF({ ...f, tags: e.target.value })} /></Field>
      <Field label="Body (Markdown)" wide><textarea className="input" rows={14} value={f.body} maxLength={100_000} onChange={(e) => setF({ ...f, body: e.target.value })} /></Field>
    </div>
    <div className="row mt-8"><Toggle label="Published" checked={f.published} onChange={(v) => setF({ ...f, published: v })} /></div>
  </Modal>;
}
