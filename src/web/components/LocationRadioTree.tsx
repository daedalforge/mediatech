import type { Location } from "../../domain/types.js";
import { buildLocationTree, type LocationNode } from "../../domain/locations.js";
import { plural } from "../format.js";

interface LocationRadioTreeProps {
  readonly name: string;
  readonly legend: string;
  readonly locations: readonly Location[];
  readonly value: string;
  readonly onValueChange: (value: string) => void;
  readonly includeAll?: boolean;
  readonly allLabel?: string;
  readonly unlocatedLabel: string;
  readonly counts?: ReadonlyMap<string, number>;
}

function countLabel(label: string, count: number | undefined): string {
  return count === undefined ? label : `${label}, ${plural(count, "livre", "livres")}`;
}

function Choice({
  id,
  name,
  value,
  label,
  ariaLabel,
  count,
  selected,
  onValueChange,
}: {
  readonly id: string;
  readonly name: string;
  readonly value: string;
  readonly label: string;
  readonly ariaLabel: string;
  readonly count: number | undefined;
  readonly selected: boolean;
  readonly onValueChange: (value: string) => void;
}) {
  return (
    <div className="location-choice">
      <input
        className="location-choice__radio"
        type="radio"
        id={id}
        name={name}
        value={value}
        checked={selected}
        aria-label={ariaLabel}
        onChange={() => onValueChange(value)}
      />
      <label className="location-choice__label" htmlFor={id}>
        <span className="location-choice__name">{label}</span>
        {count !== undefined ? <span className="location-choice__count">{count}</span> : null}
      </label>
    </div>
  );
}

function NodeList({
  nodes,
  name,
  prefix,
  selected,
  counts,
  onValueChange,
}: {
  readonly nodes: readonly LocationNode[];
  readonly name: string;
  readonly prefix: string;
  readonly selected: string;
  readonly counts: ReadonlyMap<string, number> | undefined;
  readonly onValueChange: (value: string) => void;
}) {
  return (
    <ul className="location-radio-tree">
      {nodes.map((node) => {
        const count = counts?.get(node.id);
        return (
          <li className={`location-radio-node location-radio-node--${node.level}`} key={node.id}>
            <Choice
              id={`${prefix}-${node.id}`}
              name={name}
              value={node.id}
              label={node.name}
              ariaLabel={countLabel(node.pathLabel, count)}
              count={count}
              selected={selected === node.id}
              onValueChange={onValueChange}
            />
            {node.children.length > 0 ? (
              <NodeList
                nodes={node.children}
                name={name}
                prefix={prefix}
                selected={selected}
                counts={counts}
                onValueChange={onValueChange}
              />
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

export function LocationRadioTree({
  name,
  legend,
  locations,
  value,
  onValueChange,
  includeAll = false,
  allLabel = "Tous les emplacements",
  unlocatedLabel,
  counts,
}: LocationRadioTreeProps) {
  const tree = buildLocationTree(locations);
  return (
    <fieldset className="location-choice-fieldset">
      <legend className="sr-only">{legend}</legend>
      {includeAll ? (
        <Choice
          id={`${name}-all`}
          name={name}
          value="all"
          label={allLabel}
          ariaLabel={countLabel(allLabel, counts?.get("all"))}
          count={counts?.get("all")}
          selected={value === "all"}
          onValueChange={onValueChange}
        />
      ) : null}
      <Choice
        id={`${name}-unlocated`}
        name={name}
        value="unlocated"
        label={unlocatedLabel}
        ariaLabel={countLabel(unlocatedLabel, counts?.get("unlocated"))}
        count={counts?.get("unlocated")}
        selected={value === "unlocated"}
        onValueChange={onValueChange}
      />
      {tree.length > 0 ? (
        <NodeList
          nodes={tree}
          name={name}
          prefix={name}
          selected={value}
          counts={counts}
          onValueChange={onValueChange}
        />
      ) : (
        <p className="location-form__hint">Aucun emplacement n’est encore créé.</p>
      )}
    </fieldset>
  );
}
