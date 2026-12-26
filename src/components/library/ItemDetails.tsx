'use client';

// Right panel of the library: details of the selected item.

import { useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useNavigation } from '@/components/shell/NavigationProvider';
import { AttachIcon, BookIcon, DriveIcon, Loader2, NoteIcon, PdfIcon, Pencil, Plus, RotateCcw, TrashIcon } from '@/components/ui/icons';
import { canAttachImage, canAttachPdf, getData, itemComment, postText, storedFileUrl, type CslName, type Item } from '@/data';
import { useDriveSync } from '@/components/backup/DriveSyncProvider';
import { useToast } from '@/components/ui/Toaster';
import { itemKeywords } from '@/lib/keywords';
import { tagLabel, toTagPath } from '@/lib/tags';
import { KindIcon } from '@/components/shell/KindIcon';
import { useUploads } from '@/components/upload/UploadProvider';
import { googleDocLink } from '@/lib/googleDocs';
import { textElsewhere } from '@/lib/pdf/bringText';
import { isProcessed } from '@/lib/pdf/process';
import { useDates, useTypeLabel } from './labels';
import { authorForm } from '@/lib/authors';
import { AuthorLines } from './Authors';
import { mergeTyped } from '@/lib/mergeText';
import { useLibrary } from './LibraryProvider';
import { DownloadButton } from './DownloadButton';
import { QuickTip } from '@/components/ui/QuickTip';
import { canDownload } from './useDownload';
import { useLibraryUI } from './LibraryUIProvider';
import { useItemActions } from './itemActions';
import { ConfirmTrash } from './ConfirmTrash';
import { ReferencesSection } from './ReferencesSection';
import { InfoSection, ItemCard, ShortList } from './infoParts';
import { TagBadge, useTagColor } from '@/components/tags/TagBadge';
import { EditDetailsDialog } from '@/components/details/EditDetailsDialog';
import { useNewNote } from '@/components/note/useNewNote';
import { AddToProject, AddTag } from '@/components/phone/AddToItem';
import { useShell } from '@/components/shell/ShellProvider';
import { NoteExport } from '@/components/note/NoteExport';
import { isMatrix } from '@/lib/matrix';
import { isCanvas, webAddress } from '@/lib/canvas';
import { handleText } from '@/lib/export/csl';
import { dateText } from '@/components/details/detailsDraft';
import { itemHref } from '@/lib/itemHref';

function cslDate(item: Item): string | null {
  const parts = item.csl.issued?.['date-parts']?.[0];
  if (!parts?.length) return null;
  return parts.map((p, i) => (i === 0 ? String(p) : String(p).padStart(2, '0'))).join('-');
}

export function ItemDetails({
  item,
  inTrash,
  showOpen = true,
  noteText,
  connections,
}: {
  item: Item;
  inTrash: boolean;
  showOpen?: boolean;
  /** A note's latest title and text in the editor (even before they are saved), for exporting it. */
  noteText?: { title: string; body: string };
  /** A note's sections after its projects: what it cites and mentions. */
  connections?: React.ReactNode;
}) {
  const t = useTranslations('details');
  const tDownload = useTranslations('download');
  const tNoteExport = useTranslations('note');
  const tLib = useTranslations('library');
  const typeLabel = useTypeLabel();
  const dates = useDates();
  const { facts, projects, reloadTags, track, notesAbout } = useLibrary();
  const newNote = useNewNote();
  const backup = useDriveSync();
  const { toast } = useToast();
  const tCommon = useTranslations('common');
  const ui = useLibraryUI();
  const nav = useNavigation();
  const uploads = useUploads();
  const actions = useItemActions();
  const tagColor = useTagColor();
  const keywords = itemKeywords(item);
  const showKeyword = (k: string) => {
    ui.setKeyword(k);
    nav.go('/library');
  };
  // Notes get their tags from their text (#tag), so only other items have a remove button.
  const removeTag = async (path: string) => {
    try {
      await track(getData().setItemTags(item.id, tagPaths.filter((p) => p !== path)));
      await reloadTags();
      toast(t('tagRemoved', { tag: tagLabel(path) }), {
        label: tCommon('undo'),
        onClick: () => void track(getData().setItemTags(item.id, tagPaths)).then(reloadTags),
      });
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e));
    }
  };
  // Turn a document keyword into one of the user's tags, on this item.
  const promote = async (k: string) => {
    const tag = toTagPath(k);
    if (!tag || tagPaths.some((p) => p.toLowerCase() === tag.toLowerCase())) return;
    try {
      await track(getData().setItemTags(item.id, [...tagPaths, tag]));
      await reloadTags();
      toast(t('keywordPromoted', { tag: tagLabel(tag) }));
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e));
    }
  };
  const [editing, setEditing] = useState(false);
  const [askTrash, setAskTrash] = useState(false);
  const needsProcessing = item.contentSource === 'drive_pdf' && !!item.drive && !isProcessed(item);
  const busy = uploads.processing.has(item.id);

  // File over app: the file behind this item in Drive (a note's Markdown copy, or the PDF).
  // A note's or a pasted text's Markdown copy, or the PDF itself.
  const copied = item.kind === 'note' || item.contentSource === 'pasted';
  const fileId = copied ? backup.fileOf(item.id) : item.contentSource === 'drive_pdf' || item.contentSource === 'drive_image' ? (item.drive?.fileId ?? null) : null;

  const tagPaths = facts.tagPathsByItem.get(item.id) ?? [];
  const itemProjects = projects.filter((p) => facts.projectIdsByItem.get(item.id)?.has(p.id));
  // The creations about this item: the notes that mention it with [[…]], the canvases that hold it
  // (or one of its highlights) and the matrices with it in a row. Listed in that order, each kind
  // cut short on its own, so many notes never hide the canvases and matrices.
  const creations = notesAbout(item.id);
  const creationLists = [
    { key: 'moreNotes', list: creations.filter((n) => !isCanvas(n) && !isMatrix(n)) },
    { key: 'moreCanvases', list: creations.filter(isCanvas) },
    { key: 'moreMatrices', list: creations.filter(isMatrix) },
  ] as const;
  const csl = item.csl;
  // Each name shows what else is by them; on the item's own screen, with no other filter left on.
  const names = (list: CslName[] | undefined) => {
    const people = (list ?? []).filter((n) => authorForm(n));
    return people.length ? <AuthorLines people={people} alone={!showOpen} plain={inTrash} /> : null;
  };

  // A web page's site, a post's platform; otherwise a journal (or book, proceedings…).
  const isPost = item.kind === 'source' && item.type === 'post';
  const containerLabel = item.kind === 'source' && item.type === 'webpage' ? t('siteName') : item.kind === 'source' && item.type === 'post' ? t('platform') : t('journal');
  const link = typeof csl.URL === 'string' ? csl.URL.trim() : '';
  const safeLink = link ? webAddress(link) : null;
  const rows: [string, React.ReactNode][] =
    item.kind === 'note'
      ? []
      : [
          [t('citekey'), item.citekey],
          [t('authors'), names(csl.author)],
          [t('editors'), names(csl.editor)],
          [t('date'), cslDate(item)],
          [t('postTime'), isPost && typeof item.metadata.postTime === 'string' ? item.metadata.postTime : null],
          [t('handle'), isPost ? handleText(item.metadata.handle) : null],
          [containerLabel, csl['container-title']],
          [t('postKind'), isPost && typeof csl.genre === 'string' ? csl.genre : null],
          [t('postText'), isPost && postText(item) ? <span className="whitespace-pre-line">{postText(item)}</span> : null],
          [t('volume'), csl.volume],
          [t('pages'), csl.page],
          [t('publisher'), csl.publisher],
          [t('place'), csl['publisher-place']],
          [t('archive'), csl.archive],
          [t('reference'), csl.archive_location],
          [t('doi'), csl.DOI],
          [
            t('link'),
            safeLink ? (
              <a href={safeLink} target="_blank" rel="noopener noreferrer" className="text-accent underline decoration-dust underline-offset-2 hover:decoration-accent">
                {link}
              </a>
            ) : (
              link
            ),
          ],
          [t('accessed'), csl.accessed ? dateText({ issued: csl.accessed }) : null],
          [
            t('content'),
            item.contentSource === 'drive_pdf'
              ? !isProcessed(item)
                ? t('pdfNotProcessed')
                : item.hasTextLayer === false
                ? t('pdfNoText')
                : t('pdfPages', { count: item.pageCount ?? 0 })
              : item.contentSource === 'drive_image'
                ? t('imageFile', { name: item.drive?.fileName ?? '' })
              : item.contentSource === 'pasted'
                ? googleDocLink(item)
                  ? t('fromGoogleDoc')
                  : t('pasted')
                : t('noContent'),
          ],
        ];

  const moveToTrash = async () => {
    await actions.trash(item);
    nav.go('/library');
  };

  const restore = () => actions.restore(item);

  const isNote = item.kind === 'note';
  // On a phone: the two things one does most, as big buttons; and tags and projects are added here,
  // since there is nothing to drag and no row to tick.
  const { narrow, setPanel } = useShell();
  const bigButton = 'flex h-[46px] flex-1 items-center justify-center gap-2 rounded-xl text-[15px]';
  // Icon-only buttons (Edit details, Download / Export): their name shows on hover.
  const iconClass = 'flex h-7 w-8 max-md:h-11 max-md:w-12 max-md:rounded-lg items-center justify-center rounded-md border border-dust bg-surface hover:border-stone disabled:opacity-40 aria-expanded:border-stone';
  // When it was made and changed: right below the buttons for a note, at the end for other items.
  const datesList = (
    <dl className="grid grid-cols-[96px_1fr] gap-x-3 gap-y-1 text-[12.5px]">
      <dt className="font-mono text-[10px] text-sage">{t('created')}</dt>
      <dd>{dates.full(item.createdAt)}</dd>
      <dt className="font-mono text-[10px] text-sage">{t('modified')}</dt>
      <dd>{dates.full(item.updatedAt)}</dd>
      {inTrash && item.deletedAt && (
        <>
          <dt className="font-mono text-[10px] text-sage">{t('inTrash')}</dt>
          <dd>{dates.full(item.deletedAt)}</dd>
        </>
      )}
    </dl>
  );

  return (
    <div className="flex flex-col gap-4">
      <section className="flex flex-col gap-2">
        <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-sage">
          <KindIcon kind={item.kind} type={item.type} size={13} />
          {typeLabel(item)}
        </p>
        <h2 className="font-display text-[17px] font-medium leading-snug text-balance">
          {/* In the library the title opens the item; on the item's own screen it is just the title. */}
          {showOpen && !inTrash ? (
            <Link href={itemHref(item.id)} title={tLib('open')} className="hover:text-accent hover:underline">
              {item.title}
            </Link>
          ) : (
            item.title
          )}
        </h2>
        {narrow && !inTrash && (showOpen || !isNote) && (
          <div className="mb-1 mt-1 flex gap-2">
            {showOpen && (
              <Link href={itemHref(item.id)} onClick={() => setPanel(false)} className={`${bigButton} bg-accent text-paper`}>
                {isNote ? <NoteIcon size={18} /> : <BookIcon size={18} />}
                {t(isNote || item.contentSource === 'none' ? 'openItem' : 'readItem')}
              </Link>
            )}
            {!isNote && (
              <button type="button" onClick={() => void newNote({ item })} className={`${bigButton} border border-dust bg-surface`}>
                <NoteIcon size={18} className="text-kind-note" />
                {t('newNoteOn')}
              </button>
            )}
          </div>
        )}
        {inTrash ? (
          <button
            type="button"
            onClick={() => void restore()}
            className="max-md:h-11 max-md:px-4 flex items-center gap-1.5 self-start rounded-md border border-dust bg-surface px-3 py-1 text-[12.5px] hover:border-stone"
          >
            <RotateCcw size={14} /> {tLib('restore')}
          </button>
        ) : (
          <div className="flex flex-wrap gap-2">
            {item.kind !== 'note' && (
              <QuickTip label={tLib('editDetails')} align="left">
                <button type="button" onClick={() => setEditing(true)} aria-label={tLib('editDetails')} className={iconClass}>
                  <Pencil size={15} />
                </button>
              </QuickTip>
            )}
            {fileId ? (
              <QuickTip label={t('openInDrive')} align={item.kind === 'note' ? 'left' : 'center'}>
                <a href={storedFileUrl(fileId)} target="_blank" rel="noopener noreferrer" aria-label={t('openInDrive')} className={iconClass}>
                  <DriveIcon size={15} />
                </a>
              </QuickTip>
            ) : (
              copied && (
                <QuickTip label={t(item.kind === 'note' ? 'notCopiedYet' : 'textNotCopiedYet')} align="left" wide>
                  <span tabIndex={0} aria-label={t('openInDrive')} className="flex h-7 w-8 max-md:h-11 max-md:w-12 max-md:rounded-lg cursor-default items-center justify-center rounded-md border border-dust text-stone">
                    <DriveIcon size={15} />
                  </span>
                </QuickTip>
              )
            )}
            {isNote && !isMatrix(item) && !isCanvas(item) ? (
              <QuickTip label={tNoteExport('export')}>
                <NoteExport note={noteText ? { ...item, ...noteText } : item} align="right" className={iconClass} />
              </QuickTip>
            ) : (
              canDownload(item) && (
                <QuickTip label={tDownload('download')}>
                  <DownloadButton items={[item]} align="right" className={iconClass} />
                </QuickTip>
              )
            )}
            <QuickTip label={tLib('moveToTrash')}>
              <button
                type="button"
                onClick={() => setAskTrash(true)}
                aria-label={tLib('moveToTrash')}
                className="flex h-7 w-8 items-center justify-center rounded-md max-md:h-11 max-md:w-12 max-md:rounded-lg border border-dust bg-surface text-danger hover:border-danger"
              >
                <TrashIcon size={15} />
              </button>
            </QuickTip>
          </div>
        )}
        {editing && <EditDetailsDialog item={item} onClose={() => setEditing(false)} />}
        {askTrash && <ConfirmTrash items={[item]} onConfirm={moveToTrash} onClose={() => setAskTrash(false)} />}
      </section>

      {isNote && datesList}

      {rows.some(([, v]) => v) && (
        <dl className="grid grid-cols-[96px_1fr] gap-x-3 gap-y-1 text-[12.5px]">
          {rows
            .filter(([, v]) => v)
            .map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="pt-0.5 font-mono text-[10px] text-sage">{k}</dt>
                <dd className="min-w-0 break-words">{v}</dd>
              </div>
            ))}
        </dl>
      )}

      {canAttachPdf(item) && !inTrash && (
        <div className="flex flex-col gap-1.5 rounded-lg border border-dust bg-paper p-3">
          <p className="text-[12.5px] text-sage">{t(canAttachImage(item) ? 'attachHintImage' : 'attachHint')}</p>
          <button
            type="button"
            disabled={uploads.attaching.has(item.id)}
            onClick={() => uploads.chooseAttach(item)}
            className="flex items-center gap-1.5 self-start rounded-md border border-dust bg-surface px-3 py-1 text-[12.5px] hover:border-stone disabled:opacity-60"
          >
            {uploads.attaching.has(item.id) ? <Loader2 size={14} className="animate-spin" /> : <AttachIcon size={14} />}
            {t(canAttachImage(item) ? 'attachPdfOrImage' : 'attachPdf')}
          </button>
        </div>
      )}

      {needsProcessing && !inTrash && (
        <div className="flex flex-col gap-1.5 rounded-lg border border-dust bg-paper p-3">
          <p className="text-[12.5px] text-sage">{textElsewhere(item) ? tLib('pdfTextElsewhere') : t('processHint')}</p>
          <button
            type="button"
            disabled={busy}
            onClick={() => void uploads.process(item)}
            className="flex items-center gap-1.5 self-start rounded-md border border-dust bg-surface px-3 py-1 text-[12.5px] hover:border-stone disabled:opacity-60"
          >
            {busy ? <Loader2 size={14} className="animate-spin" /> : <PdfIcon size={14} />}
            {busy ? t('processing') : t('process')}
          </button>
        </div>
      )}

      {item.kind !== 'note' && (!inTrash || itemComment(item)) && (
        <InfoSection label={t('comment')}>
          <CommentBox key={`${item.id}|${itemComment(item)}`} item={item} readOnly={inTrash} />
        </InfoSection>
      )}

      {item.kind === 'note' && item.body && showOpen && (
        // The note's own words, in a tinted box without a border: content, not metadata, and not a
        // field to type in (those are white with a border, like the comment).
        <div className="rounded-lg bg-cream px-3.5 py-3">
          <p className="line-clamp-6 whitespace-pre-line break-words text-[12.5px]">{item.body}</p>
        </div>
      )}

      <InfoSection label={t('tags')} count={tagPaths.length} action={narrow && !inTrash && !isNote && <AddTag item={item} />}>
        {tagPaths.length ? (
          <ShortList
            key={item.id}
            inline
            entries={tagPaths}
            shown={8}
            more={(count) => t('more', { count })}
            render={(path) => (
              <TagBadge
                key={path}
                path={path}
                color={tagColor(path)}
                size="md"
                onClick={() => ui.setTag(path)}
                onRemove={item.kind !== 'note' && !inTrash ? () => void removeTag(path) : undefined}
                removeLabel={t('removeTag', { tag: tagLabel(path) })}
              />
            )}
          />
        ) : (
          <Empty>{t('noTags')}</Empty>
        )}
      </InfoSection>

      {keywords.length > 0 && (
        <InfoSection label={t('keywords')} count={keywords.length}>
          <ShortList
            key={item.id}
            inline
            entries={keywords}
            shown={6}
            more={(count) => t('more', { count })}
            render={(k) => (
              <span key={k} className="group/kw inline-flex items-center rounded-full border border-dust text-[11.5px] text-sage">
                <button type="button" onClick={() => showKeyword(k)} title={t('keywordFilter', { keyword: k })} className="px-2 py-px hover:text-ink">
                  {k}
                </button>
                {item.kind !== 'note' && !inTrash && (
                  <button
                    type="button"
                    onClick={() => void promote(k)}
                    title={t('keywordToTag', { keyword: k })}
                    aria-label={t('keywordToTag', { keyword: k })}
                    className="-ml-1 hidden pr-1.5 text-stone hover:text-accent touch:inline group-hover/kw:inline focus:inline"
                  >
                    <Plus size={11} />
                  </button>
                )}
              </span>
            )}
          />
        </InfoSection>
      )}

      <InfoSection label={t('projects')} count={itemProjects.length} action={narrow && !inTrash && <AddToProject item={item} />}>
        {itemProjects.length ? (
          <ShortList
            key={item.id}
            inline
            entries={itemProjects}
            shown={6}
            more={(count) => t('more', { count })}
            render={(p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => ui.setProject(p.id)}
                className="rounded-full bg-soft px-2 py-px text-[11.5px] text-accent hover:bg-softer"
              >
                {p.name}
              </button>
            )}
          />
        ) : (
          <Empty>{t('noProjects')}</Empty>
        )}
      </InfoSection>

      {connections}

      <ReferencesSection key={item.id} item={item} inTrash={inTrash} />

      {(creations.length > 0 || (!isNote && !inTrash)) && (
        <InfoSection
          label={t(isNote ? 'mentionedIn' : 'creationsOn')}
          count={creations.length}
          action={
            !isNote &&
            !inTrash && (
              <button
                type="button"
                onClick={() => void newNote({ item })}
                className="flex max-md:hidden items-center gap-1 rounded-md bg-kind-note px-2 py-[3px] text-[12px] leading-snug text-paper hover:opacity-90"
              >
                <Plus size={12} /> {t('newNoteOn')}
              </button>
            )
          }
        >
          {creations.length > 0 && (
            <div className="flex flex-col gap-1">
              {creationLists.map(({ key, list }) => (
                <ShortList key={`${item.id}|${key}`} entries={list} shown={4} more={(count) => t(key, { count })} render={(n) => <ItemCard key={n.id} item={n} />} />
              ))}
            </div>
          )}
        </InfoSection>
      )}

      {!isNote && <div className="border-t border-dust pt-3">{datesList}</div>}
    </div>
  );
}

/**
 * The item's general comment (sources and bibliography): plain text, saved when the box loses focus.
 * Stored as the reference's "annote" field, so it travels in CSL-JSON and BibTeX exports.
 */
function CommentBox({ item, readOnly }: { item: Item; readOnly: boolean }) {
  const t = useTranslations('details');
  const { upsertItem } = useLibrary();
  const { toast } = useToast();
  const saved = itemComment(item);
  const [text, setText] = useState(saved);
  // The comment changed elsewhere (another device): here too, with what is typed and not saved yet.
  const [shown, setShown] = useState(saved);
  if (shown !== saved) {
    setShown(saved);
    setText(mergeTyped(shown, text.trim(), saved));
  }
  if (readOnly) return <p className="whitespace-pre-line text-[12.5px]">{saved}</p>;
  const save = async () => {
    const value = text.trim();
    if (value === saved) return;
    const csl = { ...item.csl };
    if (value) csl.annote = value;
    else delete csl.annote;
    try {
      upsertItem(await getData().updateItem(item.id, { csl }));
    } catch (e) {
      toast(t('commentError', { error: e instanceof Error ? e.message : String(e) }));
    }
  };
  return (
    <textarea
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => void save()}
      rows={Math.min(10, Math.max(2, text.split('\n').length + 1))}
      placeholder={t('commentPlaceholder')}
      aria-label={t('comment')}
      className="w-full resize-y rounded-md border border-dust bg-surface px-2.5 py-1.5 text-[12.5px] leading-snug outline-none placeholder:text-stone focus:border-accent2"
    />
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="text-[12.5px] italic text-stone">{children}</p>;
}
