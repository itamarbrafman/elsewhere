import { Fragment } from 'react';

export type Crumb = { label: string; onSelect?: () => void };

export function Breadcrumbs({ crumbs }: { crumbs: Crumb[] }) {
  return (
    <nav aria-label="Breadcrumb" className="haze-breadcrumbs">
      <ol>
        {crumbs.map((crumb, index) => (
          <Fragment key={crumb.label + index}>
            {index ? <li aria-hidden="true" className="haze-breadcrumb-sep">›</li> : null}
            <li>
              {crumb.onSelect ? (
                <button type="button" onClick={crumb.onSelect}>{crumb.label}</button>
              ) : (
                <span aria-current="page">{crumb.label}</span>
              )}
            </li>
          </Fragment>
        ))}
      </ol>
    </nav>
  );
}
