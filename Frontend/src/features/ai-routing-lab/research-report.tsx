import { reportSections } from './presentation';
import { useT } from '@/i18n/provider';

// A bounded, text-only renderer for local source reports. No raw HTML is executed.
function Text({ value }: { value: string }) { return <>{value.split(/(\*\*.*?\*\*)/g).map((part, i) => part.startsWith('**') ? <strong key={i}>{part.slice(2, -2)}</strong> : part)}</>; }
function Body({ content }: { content: string }) {
  return <div className="space-y-3 text-sm leading-relaxed">{content.split(/\r?\n\s*\r?\n/).map((block, i) => {
    if (block.startsWith('|')) {
      const lines = block.split(/\r?\n/).filter(line => line.startsWith('|') && !/^\|[\s:|-]+\|$/.test(line));
      return <div className="max-h-[60dvh] overflow-auto" key={i}><table className="w-full text-left text-xs"><tbody>{lines.map((line, row) => <tr key={row} className="border-b">{line.split('|').slice(1, -1).map((cell, col) => row === 0 ? <th className="p-2" key={col}><Text value={cell.trim()} /></th> : <td className="p-2" key={col}><Text value={cell.trim()} /></td>)}</tr>)}</tbody></table></div>;
    }
    return <p key={i} className="whitespace-pre-wrap break-words"><Text value={block} /></p>;
  })}</div>;
}
export function ReportHighlights({ content }: { content: string }) {
  const t = useT().aiLab.report;
  const sections = reportSections(content);
  const categories = [{ label: t.categories.objective, match: /scope|experiment contract|audit|overview/i }, { label: t.categories.method, match: /architecture|protocol|design|preprocessing|measurement/i }, { label: t.categories.findings, match: /verdict|conclusion|interpretation|recommendation|development results/i }];
  return <div className="mb-4 grid gap-3 lg:grid-cols-3">{categories.map(category => { const section = sections.find(s => category.match.test(s.heading)); return <div key={category.label} className="rounded border-l-2 border-sky-300 bg-slate-50 p-3 text-xs"><p className="mb-1 font-semibold text-sky-800">{category.label}</p><p className="whitespace-pre-wrap">{section ? section.body.split(/\r?\n\s*\r?\n/)[0].replace(/\*\*/g, '') : t.noSection}</p>{section && <p className="mt-2 text-slate-500">{t.sourceSection(section.heading)}</p>}</div>; })}</div>;
}
export function ResearchReport({ content }: { content: string }) {
  return <div className="mt-4 space-y-5 border-l-2 border-sky-100 pl-4">{reportSections(content).map((section, i) => <section key={i}><h3 className="mb-2 font-semibold text-slate-800">{section.heading}</h3><Body content={section.body} /></section>)}</div>;
}
