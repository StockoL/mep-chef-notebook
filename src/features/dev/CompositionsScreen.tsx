/**
 * A check of the compositions with synthetic content (not in production
 * builds). Playwright uses it to prove that switching regions on a narrow
 * screen keeps selection, scroll position and unsaved work (directive §30).
 * Not a culinary screen: real compositions get real content from S1.
 */

import { useState } from 'preact/hooks';
import { CollectionDetail, ContentContext, ParallelWorkspace } from '../../ui/compositions/Compositions';
import { PageHeading } from '../../ui/primitives/Page';

const ITEMS = Array.from({ length: 40 }, (_, i) => ({ id: `item-${i + 1}`, name: `Example item ${i + 1}` }));

function Paragraphs({ count, prefix }: { count: number; prefix: string }) {
  return (
    <>
      {Array.from({ length: count }, (_, i) => (
        <p key={i}>
          {prefix} paragraph {i + 1}. Synthetic text to give the region some length, so its scroll position can be checked.
        </p>
      ))}
    </>
  );
}

export function CompositionsScreen() {
  const [selected, setSelected] = useState<string | null>(null);
  const [region, setRegion] = useState('collection');
  const item = ITEMS.find((i) => i.id === selected);

  return (
    <div class="flow dev-compositions">
      <PageHeading title="Screen layouts">Screen layouts</PageHeading>
      <p class="text-muted">A check of the four layouts with made-up content. Not part of the notebook.</p>

      <h2>Collection and detail</h2>
      <CollectionDetail
        name="cd"
        active={region}
        onActiveChange={setRegion}
        collection={{
          id: 'collection',
          label: 'Items',
          content: (
            <ul class="dev-list" role="list">
              {ITEMS.map((i) => (
                <li key={i.id}>
                  <button
                    type="button"
                    class="dev-list__item"
                    aria-current={i.id === selected ? 'true' : undefined}
                    onClick={() => {
                      setSelected(i.id);
                      setRegion('detail');
                    }}
                  >
                    {i.name}
                  </button>
                </li>
              ))}
            </ul>
          ),
        }}
        detail={{
          id: 'detail',
          label: 'Detail',
          content: item ? (
            <div class="flow">
              <h3 data-testid="detail-name">{item.name}</h3>
              <label class="label" for="dev-note">
                Unsaved note
              </label>
              <textarea id="dev-note" class="textarea" rows={3} />
              <Paragraphs count={20} prefix="Detail" />
            </div>
          ) : (
            <p>Choose an item.</p>
          ),
        }}
      />

      <h2>Content and context</h2>
      <ContentContext
        name="cc"
        content={{ id: 'content', label: 'Content', content: <Paragraphs count={6} prefix="Content" /> }}
        context={{
          id: 'context',
          label: 'Context',
          content: (
            <div class="flow">
              <label class="label" for="dev-context-note">
                Context note
              </label>
              <input id="dev-context-note" class="input" />
              <Paragraphs count={3} prefix="Context" />
            </div>
          ),
        }}
      />

      <h2>Parallel workspace</h2>
      <ParallelWorkspace
        name="pw"
        regions={[
          { id: 'evidence', label: 'Evidence', content: <Paragraphs count={4} prefix="Evidence" /> },
          { id: 'draft', label: 'Draft', content: <Paragraphs count={4} prefix="Draft" /> },
        ]}
      />
    </div>
  );
}
