import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search } from 'lucide-react';
import { searchUsersBySkillAPI, weekdays } from '../api/user.api';
import Partner from '../components/Partner';
import { Notice } from '../components/UI';

function SkillSearch({ value, change, submitted }) {
  const [suggestions, setSuggestions] = useState([]),
    [active, setActive] = useState(-1),
    [open, setOpen] = useState(false);
  useEffect(() => {
    setSuggestions([]);
    setActive(-1);
    if (value.trim().length < 2 || value.trim() === submitted) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const labels = await searchUsersBySkillAPI(
          { skill: value.trim(), suggest: 1 },
          controller.signal,
        );
        if (!controller.signal.aborted) setSuggestions(labels);
      } catch {
        /* Search remains available when suggestions fail. */
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [value, submitted]);
  useEffect(() => {
    if (active >= 0) document.getElementById('option-' + active)?.scrollIntoView({ block: 'nearest' });
  }, [active]);
  const visible = open && suggestions.length > 0;
  function choose(i) {
    change(suggestions[i]);
    setActive(-1);
    setOpen(false);
  }
  function keys(e) {
    if (e.key === 'Escape' && open) {
      e.preventDefault();
      setOpen(false);
    }
    if (!suggestions.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setOpen(true);
      setActive((i) =>
        e.key === 'ArrowDown' ? Math.min(i + 1, suggestions.length - 1) : Math.max(0, i - 1),
      );
    }
    if (visible && active >= 0 && e.key === 'Enter') {
      e.preventDefault();
      choose(active);
    }
  }
  return (
    <div className="search-field grow">
      <Search aria-hidden="true" />
      <input
        role="combobox"
        aria-label="Skill or partner name"
        aria-expanded={visible}
        aria-autocomplete="list"
        aria-controls="suggestions"
        aria-activedescendant={visible && active >= 0 ? 'option-' + active : undefined}
        maxLength={100}
        required
        placeholder="Skill or partner name"
        autoComplete="off"
        value={value}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onChange={(e) => {
          change(e.target.value);
          setOpen(true);
        }}
        onKeyDown={keys}
      />
      <ul id="suggestions" role="listbox" aria-label="Suggestions" hidden={!visible}>
        {suggestions.map((s, i) => (
          <li
            key={s}
            role="option"
            id={'option-' + i}
            aria-selected={active === i}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => choose(i)}
          >
            {s}
          </li>
        ))}
      </ul>
    </div>
  );
}

const defaults = { location: '', day: '', rating: '' };
export default function Browse() {
  const [params, setParams] = useSearchParams();
  const submitted = params.get('skill') || '',
    page = Number(params.get('page')) || 1;
  const [skill, setSkill] = useState(submitted),
    [filters, setFilters] = useState(defaults);
  const [result, setResult] = useState({}),
    [revision, setRevision] = useState(0);
  useEffect(() => {
    setSkill(submitted);
    const currentFilters = Object.fromEntries(
      Object.keys(defaults).map((key) => [key, params.get(key) || '']),
    );
    setFilters(currentFilters);
    if (!submitted) {
      setResult({});
      return;
    }
    const controller = new AbortController();
    setResult({ loading: true });
    searchUsersBySkillAPI({ skill: submitted, ...currentFilters, page }, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setResult(data);
      })
      .catch((err) => {
        if (!controller.signal.aborted)
          setResult({ error: err.response?.data?.message || 'Unable to search partners.' });
      });
    return () => controller.abort();
  }, [params, revision, submitted, page]);
  const change = (e) => setFilters({ ...filters, [e.target.name]: e.target.value });
  function search(next = filters) {
    if (!skill.trim()) return;
    const query = { skill: skill.trim() };
    for (const key of Object.keys(defaults)) if (next[key]) query[key] = next[key];
    setParams(query);
  }
  function go(n) {
    setParams({ ...Object.fromEntries(params), page: String(n) });
    window.scrollTo(0, 0);
  }
  const { loading, error, profiles, more } = result;
  return (
    <>
      <header className="heading">
        <h1>Find a skill partner</h1>
      </header>
      <form
        className="stack"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          search();
        }}
      >
        <div className="row">
          <SkillSearch value={skill} change={setSkill} submitted={submitted} />
          <button className="primary" disabled={!skill.trim()}>
            Search
          </button>
        </div>
        <div className="filters">
          <label>
            Location
            <input
              name="location"
              maxLength={100}
              placeholder="Any location"
              value={filters.location}
              onChange={change}
            />
          </label>
          <label>
            Availability
            <select name="day" value={filters.day} onChange={change}>
              <option value="">Any day</option>
              {weekdays.map((day) => (
                <option key={day}>{day}</option>
              ))}
            </select>
          </label>
          <label>
            Minimum rating
            <select name="rating" value={filters.rating} onChange={change}>
              <option value="">Any rating</option>
              {[5, 4, 3, 2, 1].map((n) => (
                <option key={n} value={n}>
                  {n}+ stars
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="quiet"
            onClick={() => {
              setFilters(defaults);
              if (submitted) setParams({ skill: submitted });
            }}
          >
            Clear filters
          </button>
        </div>
      </form>
      <section className="section" aria-live="polite">
        {submitted ? (
          <h2 className="section-title">Results for “{submitted}”</h2>
        ) : (
          <p className="empty">Search for a skill like Python or guitar, or enter a partner’s name.</p>
        )}
        {loading && <p className="empty">Searching…</p>}
        <Notice error={error} retry={() => setRevision((v) => v + 1)} />
        {profiles?.length > 0 && (
          <span className="sr-only">
            {profiles.length} partners on page {page}
          </span>
        )}
        {profiles?.length === 0 && (
          <p className="empty">No partners found. Try another skill or fewer filters.</p>
        )}
      </section>
      {profiles?.map((p) => (
        <Partner person={p} key={p._id} search={submitted} />
      ))}
      {profiles && (more || page > 1) && (
        <nav aria-label="Result pages" className="row section">
          {page > 1 && <button onClick={() => go(page - 1)}>Previous</button>}Page {page}
          {more && page < 499 && <button onClick={() => go(page + 1)}>Next</button>}
        </nav>
      )}
    </>
  );
}
