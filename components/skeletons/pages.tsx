import React from 'react';
import { BarRows, Block, Chart, Field, FigureRow, Header, Line, ListRows, Page, Panel, Pills, Table, card, times, uneven } from './blocks';

/**
 * One skeleton per page, in the order and size of the real sections.
 * When a page gets a new section at the top, add it here too.
 */

const bigCard = 'rounded-3xl border border-line bg-surface';

/** Search on one side, filters on the other. */
function FilterBar({ className, search, field = 'h-[38px]', children }: { className: string; search: string; field?: string; children: React.ReactNode }) {
  return (
    <div className={className}>
      <Block className={`w-full ${field} ${search}`} />
      {children}
    </div>
  );
}

const statusPills = <Pills widths={['w-10', 'w-12', 'w-14', 'w-16', 'w-14']} className="h-[34px] rounded-xl px-3" />;
/** The same in lists that leave room for a scrollbar on a phone. */
const scrollPills = <div className="w-full pb-2 md:w-auto md:pb-0">{statusPills}</div>;

function ChartCard({ className = '', children }: { className?: string; children: React.ReactNode }) {
  return (
    <div className={`p-5 ${bigCard} ${className}`}>
      <div className="mb-4 text-xs"><Line w="w-32" /></div>
      {children}
    </div>
  );
}

const Donut = () => (
  <div className="grid h-[260px] place-items-center">
    <span className="block h-40 w-40 rounded-full border-[26px] border-secondary/15 motion-safe:animate-pulse" />
  </div>
);

const split = (left: string, right: string) => <div className="flex justify-between"><Line w={left} /><Line w={right} /></div>;
const progress = <div>{split('w-16', 'w-8')}<Block className="mt-1 h-1.5 rounded-full" /></div>;

/** Icon, two lines and a badge on top: projects, clients and marketplace cards. */
function PersonCard({ i, className, small, children }: { i: number; className: string; small?: boolean; children: React.ReactNode }) {
  return (
    <div className={`${card} ${className}`}>
      <div className={`flex gap-3 ${small ? 'mb-3 items-center' : 'mb-3.5 items-start'}`}>
        <Block className={small ? 'h-8 w-8 shrink-0' : 'h-10 w-10 shrink-0'} />
        <div className="min-w-0 flex-1 text-xs"><Line w={uneven(i)} />{!small && <Line w={uneven(i + 1)} />}</div>
        <Block className="h-6 w-16 shrink-0 rounded-md" />
      </div>
      {children}
    </div>
  );
}

export function Dashboard() {
  return (
    <Page>
      <Header title="w-56" note="w-40" buttons={['w-44', 'w-32']} />
      <div className="grid items-start gap-5 xl:grid-cols-[380px_minmax(0,1fr)]">
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-1">
          <Panel link="w-16">
            <div className="mb-2 flex gap-2"><Block className="h-11 flex-1" /><Block className="h-11 w-10 shrink-0" /></div>
            {times(5, (i) => (
              <div key={i} className="flex items-center gap-3 px-1 py-1 text-xs">
                <span className="grid h-10 w-8 shrink-0 place-items-center"><Block className="h-6 w-6 rounded-lg" /></span>
                <div className="min-w-0 flex-1 py-1"><Line w={uneven(i)} /><Line w="w-24" /></div>
              </div>
            ))}
          </Panel>
          <Panel title="w-44" link="w-16"><ListRows rows={3} /></Panel>
        </div>
        <div className="min-w-0 space-y-5">
          <FigureRow notes="111110" />
          <div className={`px-4 py-3.5 text-xs sm:px-5 ${card}`}>
            {times(3, (i) => <Line key={i} w={uneven(i + 3)} />)}
            <div className="mt-2 flex min-h-9 flex-wrap items-center gap-x-5"><Line w="w-40" /><Line w="w-28" /><Line w="w-36" /></div>
          </div>
          <Panel>
            <div className="mb-3 text-xs"><Line w="w-64" /></div>
            <Chart className="h-[250px]" columns={16} />
          </Panel>
          <div className="grid gap-5 lg:grid-cols-2">
            <Panel link="w-20"><BarRows rows={4} /></Panel>
            <Panel link="w-16"><BarRows rows={4} /></Panel>
          </div>
          <div className="grid gap-5 lg:grid-cols-2">
            <Panel title="w-48" link="w-12"><ListRows rows={4} lines={2} /></Panel>
            <Panel title="w-48" link="w-12"><ListRows rows={5} lines={2} /></Panel>
          </div>
        </div>
      </div>
    </Page>
  );
}

const expensesTop = (buttons: string[]) => (
  <>
    <Header title="w-28" note="w-72" buttons={buttons} />
    <Pills widths={['w-14', 'w-16', 'w-20', 'w-10']} />
  </>
);

export function Expenses() {
  return (
    <Page>
      {expensesTop(['w-40', 'w-24', 'w-36'])}
      <FigureRow notes="1211" />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <ChartCard className="lg:col-span-2"><Chart className="h-[260px]" columns={7} /></ChartCard>
        <ChartCard><Donut /></ChartCard>
      </div>
      <div className={`flex flex-col gap-3 p-4 sm:min-h-[92px] sm:flex-row sm:items-center sm:p-5 ${bigCard}`}>
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <Block className="h-10 w-10 shrink-0" />
          <div className="min-w-0 flex-1 text-[13px]"><Line w="w-24" /><Line w="w-2/3" />{times(2, (i) => <Line key={i} w="w-3/4" className="sm:hidden" />)}</div>
        </div>
        <Block className="h-[38px] w-full sm:w-40" />
      </div>
      <div className={`overflow-hidden ${bigCard}`}>
        <FilterBar className="flex flex-col justify-between gap-3 border-b border-line p-4 md:flex-row" search="md:w-64">
          <div className="flex gap-2.5"><Block className="h-[38px] w-36" /><Block className="h-[38px] w-36" /></div>
        </FilterBar>
        <Table columns={5} lines={2} icon="h-7 w-7" />
      </div>
    </Page>
  );
}

export function ExpenseArchive() {
  return (
    <Page>
      {expensesTop(['w-40', 'w-36'])}
      <div className={`flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center lg:p-5 ${bigCard}`}>
        <div className="flex items-center gap-3"><Block className="h-10 w-10 shrink-0" /><div><div className="text-base sm:text-lg"><Line w="w-44" /></div><div className="mt-0.5 text-xs"><Line w="w-48" /></div></div></div>
        <div className="flex gap-2.5"><Block className="h-10 w-40" /><Block className="h-10 w-40" /></div>
      </div>
      <FigureRow notes="1111" />
      <div className={`space-y-4 p-5 ${bigCard}`}>
        <div className="flex flex-wrap gap-3"><Block className="h-[38px] w-full md:w-72" />{statusPills}</div>
        <div className="flex flex-wrap gap-3 border-t border-line pt-3"><Block className="h-[38px] w-40" /><Block className="h-[38px] w-44" /></div>
      </div>
      <div className={`overflow-hidden ${bigCard}`}><Table columns={5} lines={2} icon="h-7 w-7" rows={10} /></div>
    </Page>
  );
}

export function Finance() {
  return (
    <Page>
      <Header title="w-28" note="w-72" long buttons={['w-56', 'w-28', 'w-28', 'w-24', 'w-44']} />
      <div className={`flex flex-col justify-between gap-4 p-4 sm:p-5 lg:flex-row lg:items-center ${bigCard}`}>
        <div><div className="text-xs"><Line w="w-56" /></div><div className="mt-1 text-lg sm:text-xl"><Line w="w-36" /></div></div>
        <div className="flex flex-wrap gap-2.5"><Block className="h-9 w-40" /><Block className="h-9 w-44" /></div>
      </div>
      <FigureRow notes="1110" />
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {times(4, (i) => (
          <div key={i} className={`flex min-h-[110px] flex-col justify-between p-4 ${card}`}>
            <div className="flex justify-between text-xs"><Line w="w-16" /><Line w="w-8" /></div>
            <div className="text-lg"><Line w="w-20" /></div>
            <Block className="h-1.5 rounded-full" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <ChartCard className="lg:col-span-2"><Chart className="h-[260px]" /></ChartCard>
        <ChartCard><Donut /></ChartCard>
      </div>
      <div className={`overflow-hidden ${bigCard}`}>
        <FilterBar className="flex flex-col justify-between gap-3 border-b border-line p-4 md:flex-row" search="md:w-64">
          <div className="flex gap-2.5"><Block className="h-[38px] w-32" /><Block className="h-[38px] w-32" /></div>
        </FilterBar>
        <Table columns={5} lines={2} icon="h-7 w-7" />
      </div>
    </Page>
  );
}

export function Invoices() {
  return (
    <Page>
      <Header title="w-28" note="w-64" buttons={['w-28', 'w-36']} />
      <FigureRow notes="1000" />
      <FilterBar className={`flex flex-col items-center justify-between gap-3 p-3.5 md:flex-row ${bigCard}`} search="md:w-80">{statusPills}</FilterBar>
      <div className={`overflow-hidden ${bigCard}`}><Table columns={6} lines={2} /></div>
    </Page>
  );
}

/** Invoice and proposal builder: the form on the left, the paper on the right. */
function Paper() {
  return (
    <div className="hidden min-w-0 flex-1 lg:block">
      <div className={`space-y-8 p-10 ${card}`}>
        <div className="flex justify-between"><Block className="h-10 w-36" /><div className="w-28 text-xs">{times(3, (i) => <Line key={i} w={uneven(i)} />)}</div></div>
        <div className="text-sm">{times(3, (i) => <Line key={i} w="w-1/3" />)}</div>
        <ListRows rows={6} />
        <div className="ml-auto w-48 text-sm">{times(3, (i) => <Line key={i} w="w-full" />)}</div>
      </div>
    </div>
  );
}

const formCard = (fields: number, key?: number) => (
  <div key={key} className={`space-y-4 p-6 ${card}`}>
    <div className="text-sm"><Line w="w-40" /></div>
    <Field />
    <div className="grid grid-cols-2 gap-4">{times(fields, (i) => <Field key={i} />)}</div>
  </div>
);

export function InvoiceForm() {
  return (
    <div className="pb-24">
      <div className="border-b border-line bg-surface">
        <div className="mx-auto flex h-20 max-w-[1400px] items-center gap-4 px-4 md:px-8">
          <Block className="h-10 w-10 shrink-0" />
          <div className="mr-auto min-w-0"><div className="text-xl"><Line w="w-40" /></div><div className="text-xs"><Line w="w-52" /></div></div>
          <Block className="hidden h-11 w-36 sm:block" /><Block className="h-11 w-36" />
        </div>
      </div>
      <div className="mx-auto mt-8 flex max-w-[1400px] items-start gap-8 px-4 md:px-8">
        <div className="w-full shrink-0 space-y-6 lg:w-[450px]">{formCard(4)}{formCard(2)}</div>
        <Paper />
      </div>
    </div>
  );
}

export function ProposalForm() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-line pb-4 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <Block className="h-10 w-10 shrink-0" />
          <div className="min-w-0"><div className="text-xl"><Line w="w-44" /></div><div className="text-xs"><Line w="w-72" /><Line w="w-24" className="sm:hidden" /></div></div>
        </div>
        <div className="flex items-center gap-2"><Block className="h-9 w-20" /><Block className="h-9 w-32 max-sm:h-16" /><Block className="h-9 w-40 max-sm:h-16" /></div>
      </div>
      <div className="flex items-start gap-8">
        <div className="w-full shrink-0 space-y-6 xl:w-5/12">{formCard(4)}{formCard(4)}</div>
        <Paper />
      </div>
    </div>
  );
}

export function RequirementForm() {
  return (
    <Page className="!max-w-[1240px]">
      <Header title="w-72" note={null} buttons={['w-36', 'w-32', 'w-44']} />
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-5">
          <Panel title="w-20">
            <div className="space-y-4">
              <Field />
              <Field field="h-32" />
              <div className="grid gap-4 sm:grid-cols-2">{times(4, (i) => <Field key={i} />)}</div>
            </div>
          </Panel>
          <Panel title="w-16"><div className="grid gap-4 sm:grid-cols-2">{times(4, (i) => <Field key={i} />)}</div></Panel>
        </div>
        <Panel title="w-40"><div className="space-y-2 text-xs">{times(5, (i) => <Line key={i} w={uneven(i)} />)}</div></Panel>
      </div>
    </Page>
  );
}

export function Projects() {
  return (
    <Page>
      <div className="space-y-6">
        <Header title="w-28" note="w-80" buttons={['w-36', 'w-36']} />
        <FigureRow notes="000110" />
        <div className={`space-y-3.5 p-4 ${card}`}>
          <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
            <Block className="h-[46px] w-full lg:w-96" />
            <div className="flex flex-1 flex-wrap gap-2.5 lg:max-w-2xl"><Block className="h-[38px] min-w-[200px] flex-1" /><Block className="h-[38px] w-32" /><Block className="h-[38px] w-36" /></div>
          </div>
          <div className="border-t border-line pt-1 text-[13px]"><Line w="w-48" /></div>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {times(8, (i) => (
          <PersonCard key={i} i={i} className="p-5">
            <div className="mb-3 text-sm"><Line w={uneven(i + 3)} /></div>
            <Block className="mb-4 h-6 w-32 rounded" />
            <div className="space-y-3 border-t border-line pt-3 text-[13px]">
              {progress}
              <div className="pt-1">{split('w-20', 'w-14')}</div>
              <div className="flex items-center justify-between border-t border-line pt-2"><Block className="h-8 w-28 rounded-lg" /><Block className="h-6 w-6 rounded-full" /></div>
            </div>
          </PersonCard>
        ))}
      </div>
    </Page>
  );
}

export function Tasks() {
  return (
    <Page>
      <Header title="w-20" note="w-72" buttons={['w-24', 'w-36', 'w-28']} />
      <FigureRow notes="1001" />
      <Pills widths={['w-16', 'w-16']} />
      <div className="space-y-6">
        <div className={`p-4 md:p-5 ${card}`}>
          <div className="mb-3 text-xs"><Line w="w-24" /></div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <Block className="h-[42px] w-full sm:flex-1" />
            <div className="flex w-full flex-wrap gap-2 sm:w-auto"><Block className="h-9 w-40" /><Block className="h-9 w-36" /><Block className="h-9 w-28" /></div>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {times(2, (c) => (
            <div key={c} className="space-y-3">
              <div className="px-1 text-sm"><Line w="w-24" /></div>
              <div className="space-y-2.5">
                {times(4, (i) => (
                  <div key={i} className={`flex gap-3 p-3.5 ${card}`}>
                    <Block className="mt-0.5 h-5 w-5 shrink-0 rounded-md" />
                    <div className="min-w-0 flex-1 text-sm"><Line w={uneven(i + c)} /><Line w="w-32" className="text-[13px]" /></div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </Page>
  );
}

export function Timesheets() {
  return (
    <Page>
      <Header title="w-36" note="w-72" buttons={['w-32', 'w-24', 'w-36', 'w-28']} />
      <Panel title="w-16" link="w-16">
        <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_9rem] md:items-end"><Field /><Field /><Block className="h-11" /></div>
      </Panel>
      <Panel title="w-36" link="w-32"><div className="py-6 text-xs"><Line w="w-44" className="justify-center" /></div><div className="mt-3 text-xs"><Line w="w-80" /></div></Panel>
      <FigureRow notes="000010" />
      <div className={`p-5 sm:p-6 ${bigCard}`}>
        <div className="mb-5 flex items-center justify-between text-xs"><Line w="w-24" className="h-7" /><Line w="w-40" /></div>
        <Chart className="h-[135px]" columns={7} />
      </div>
      <div className={`overflow-hidden ${bigCard}`}>
        <div className="flex flex-col justify-between gap-3 border-b border-line p-4 sm:p-5 xl:flex-row xl:items-center">
          <div className="text-sm"><Line w="w-40" /></div>
          <div className="flex flex-wrap gap-2"><Block className="h-[38px] w-52" /><Block className="h-[38px] w-40" /><Block className="h-[38px] w-40" /></div>
        </div>
        <Table columns={7} />
      </div>
    </Page>
  );
}

export function TeamTime() {
  return (
    <Page>
      <Header title="w-32" note="w-80" buttons={['w-10', 'w-32', 'w-10']} />
      <FigureRow notes="0002" />
      <div className={`overflow-hidden ${card}`}>
        <div className="px-4 pb-3 pt-4 text-sm sm:px-5"><Line w="w-20" /></div>
        <Table columns={7} rows={4} lines={2} head="py-2.5 border-t" cell="py-3" />
      </div>
      <Panel title="w-40"><BarRows rows={4} /></Panel>
    </Page>
  );
}

export function TeamLogs() {
  return (
    <Page>
      <Header title="w-28" note="w-72" />
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-5 md:grid-cols-3"><div className={`p-5 ${bigCard}`}><Field field="h-[50px]" /></div></div>
        <div className={`p-5 sm:p-6 ${bigCard}`}><ListRows rows={6} lines={2} /></div>
      </div>
    </Page>
  );
}

export function Roadmap() {
  return (
    <Page>
      <Header title="w-28" note="w-72" buttons={['w-36', 'w-36', 'w-40']} />
      <FigureRow notes="100001" />
      <div className={`flex flex-col justify-between gap-3 p-2 xl:flex-row xl:items-center ${card}`}>
        <Block className="h-[50px] w-full xl:w-80" />
        <div className="flex flex-wrap gap-2"><Block className="h-[38px] w-72" /><Block className="h-[38px] w-52" /><Block className="h-[38px] w-40" /></div>
      </div>
      <div className="space-y-6">
        {times(4, (i) => (
          <div key={i} className={`overflow-hidden ${bigCard}`}>
            <div className="flex items-center gap-3 px-5 py-4">
              <Block className="h-9 w-9 shrink-0" />
              <div className="min-w-0 flex-1 text-sm"><Line w={i % 2 ? 'w-52' : 'w-64'} /></div>
              <Block className="h-2 w-28 rounded-full" />
            </div>
            {i === 0 && (
              <div className="space-y-4 border-t border-line p-5">
                {times(2, (r) => (
                  <div key={r} className="rounded-2xl border border-line p-4 sm:p-5">
                    <Block className="mb-1.5 h-6 w-48 rounded-md" />
                    <div className="text-base"><Line w={uneven(r)} /></div>
                    <div className="mt-1.5 text-[13px]"><Line w="w-40" /></div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </Page>
  );
}

export function Seo() {
  return (
    <Page>
      <Header title="w-48" note="w-80" buttons={['w-32', 'w-36', 'w-36']} />
      <FigureRow notes="11p0" />
      <FilterBar className={`flex flex-col items-center justify-between gap-3 p-3.5 md:flex-row ${card}`} search="md:flex-1" field="h-[42px]">{scrollPills}</FilterBar>
      <div className="space-y-4">
        {times(3, (i) => (
          <div key={i} className={`flex flex-col justify-between gap-6 p-5 sm:p-6 lg:min-h-[207px] lg:flex-row lg:items-center ${card}`}>
            <div className="min-w-0 flex-1 space-y-2.5 text-xs"><Line w="w-48" /><div className="text-lg"><Line w={uneven(i)} /></div><Line w="w-2/3" /><Line w="w-1/2" /></div>
            <div className="grid grid-cols-2 gap-2.5 rounded-2xl border border-line p-3.5 sm:grid-cols-4">{times(4, (b) => <Block key={b} className="h-16 w-24" />)}</div>
            <div className="flex gap-2 lg:flex-col"><Block className="h-9 w-36" /><Block className="h-9 w-36" /></div>
          </div>
        ))}
      </div>
    </Page>
  );
}

export function SeoWorkspace() {
  return (
    <div className="mx-auto max-w-[1750px] space-y-6 pb-20">
      <Header title="w-64" note="w-80" long buttons={['w-32', 'w-40', 'w-36', 'w-32', 'w-32']} />
      <FigureRow notes="11111" />
      <div className={`p-1.5 max-sm:pb-2.5 ${card}`}><Pills widths={['w-20', 'w-24', 'w-28', 'w-16', 'w-20']} className="h-11 rounded-xl px-4" /></div>
      <div className="space-y-4">
        <div className={`flex flex-col items-center justify-between gap-3 p-3.5 lg:flex-row ${card}`}>
          <Block className="h-[46px] w-full lg:w-52" />
          <Block className="h-[38px] w-full max-w-md" />
          <div className="flex w-full flex-wrap gap-2 lg:w-auto"><Block className="h-[38px] w-44" /><Block className="h-[38px] w-52" /></div>
        </div>
        <div className="px-1 text-xs"><Line w="w-48" className="!h-6" /></div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:gap-5 xl:grid-cols-3">
          {times(6, (i) => (
            <div key={i} className={`p-5 text-xs ${card}`}>
              <div className="flex justify-between"><Block className="h-6 w-20 rounded-lg" /><Block className="h-6 w-24 rounded-lg" /></div>
              <div className="my-3"><Line w={uneven(i)} /><Line w={uneven(i + 1)} /></div>
              <div className="border-t border-line pt-3"><Line w="w-2/3" /></div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Proposals and requirements: the same list with other words. */
export function Documents({ notes = '0000' }: { notes?: string }) {
  return (
    <Page>
      <Header title="w-36" note="w-64" buttons={['w-36', 'w-40']} />
      <FigureRow notes={notes} />
      <FilterBar className={`flex flex-col items-center justify-between gap-3 p-3.5 md:flex-row ${card}`} search="md:flex-1" field="h-[42px]">{scrollPills}</FilterBar>
      <div className={`overflow-hidden ${card}`}><Table columns={6} rows={6} lines={3} icon="h-10 w-10" head="py-3.5" cell="py-4" /></div>
    </Page>
  );
}

export function Marketplace() {
  return (
    <Page>
      <Header title="w-36" note="w-96" long buttons={['w-24', 'w-36']} />
      <FigureRow notes="2100" />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {times(4, (i) => (
          <div key={i} className={`p-4 sm:p-5 ${bigCard}`}>
            <div className="flex items-center gap-2.5 text-sm"><Block className="h-5 w-5 shrink-0 rounded-md" /><Line w="w-28" /></div>
            <div className="mt-3 text-lg"><Line w="w-20" /></div>
            <div className="text-xs"><Line w="w-36" /></div>
            <Block className="mt-3 h-1.5 rounded-full" />
            <div className="mt-2 text-xs"><Line w="w-32" /></div>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-6 pt-2 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center"><div className="text-xs"><Line w="w-36" /></div><Block className="h-[34px] w-full sm:w-80" /></div>
          <Block className="h-[42px]" />
          <div className="space-y-2.5">{times(5, (i) => <div key={i} className={`p-4 text-xs ${card}`}><Block className="mb-1 h-6 w-40 rounded-md" /><Line w={uneven(i)} /><Line w="w-32" /></div>)}</div>
        </div>
        <div className="space-y-4"><div className="text-xs"><Line w="w-28" /></div><Panel><BarRows rows={4} /></Panel></div>
      </div>
    </Page>
  );
}

const viewRow = <div className="flex flex-wrap items-center gap-2"><Block className="h-11 min-w-[220px] flex-1" /><Pills widths={['w-10', 'w-10']} /></div>;

export function Platform() {
  return (
    <Page>
      <Header title="w-32" note="w-80" buttons={['w-36', 'w-36']} />
      {viewRow}
      <FigureRow notes="2101" />
      <Pills widths={['w-10', 'w-20', 'w-16', 'w-16', 'w-20']} />
      <div className="grid grid-cols-1 gap-5 pb-6 md:grid-cols-2 lg:grid-cols-3">
        {times(6, (i) => (
          <PersonCard key={i} i={i} small className="p-6">
            <div className="mb-2 text-base leading-snug"><Line w={uneven(i + 3)} /></div>
            <div className="mb-4 text-xs leading-relaxed"><Line w={uneven(i + 2)} /></div>
            <div className="my-3 border-t border-line pb-4 pt-3 text-[13px]">{progress}</div>
            <div className="border-t border-line pt-3 text-[13px]">{split('w-16', 'w-10')}{split('w-20', 'w-16')}</div>
          </PersonCard>
        ))}
      </div>
    </Page>
  );
}

export function ProjectDetails() {
  return (
    <Page>
      <Header title="w-72" note="w-56" buttons={['w-32', 'w-32', 'w-11']} />
      <FigureRow notes="0000" />
      <Pills widths={['w-10', 'w-16', 'w-10', 'w-10']} />
      <div className={`min-h-[500px] p-6 md:p-10 ${bigCard}`}>
        <div className="mx-auto max-w-4xl">
          <div className="mb-6 flex items-center gap-3.5 border-b border-line pb-6">
            <Block className="h-12 w-12 shrink-0" />
            <div className="min-w-0 flex-1"><div className="text-xl"><Line w="w-40" /></div><div className="text-xs"><Line w="w-56" /></div></div>
          </div>
          <div className="text-sm leading-relaxed">{times(8, (i) => <Line key={i} w={uneven(i)} />)}</div>
        </div>
      </div>
    </Page>
  );
}

export function Clients() {
  return (
    <Page>
      <div className="space-y-4">
        <Header title="w-24" note="w-64" buttons={['w-36', 'w-32']} />
        {viewRow}
        <FigureRow notes="2100" />
        <div className={`space-y-3.5 p-4 ${card}`}>
          <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
            <Block className="h-12 w-full lg:w-[420px]" />
            <div className="flex flex-wrap gap-2.5"><Block className="h-[38px] w-28" /><Block className="h-[38px] w-36" /><Block className="h-[38px] w-32" /></div>
          </div>
          <div className="border-t border-line pt-1 text-[13px]"><Line w="w-48" /></div>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {times(8, (i) => (
          <PersonCard key={i} i={i} className="p-5 md:p-6">
            <div className="space-y-1.5 border-y border-line py-2.5 text-[13px]">{split('w-16', 'w-16')}<Line w="w-40" /></div>
            <div className="mt-2 pt-3.5 text-[13px]">{split('w-14', 'w-16')}<div className="text-base">{split('w-16', 'w-20')}</div></div>
            <div className="mt-3 flex gap-1.5 border-t border-line pt-2"><Block className="h-8 flex-1 rounded-lg" /><Block className="h-8 w-7 rounded-lg" /><Block className="h-8 w-7 rounded-lg" /></div>
          </PersonCard>
        ))}
      </div>
    </Page>
  );
}

/** The mailbox: folders, the list, and the place where a conversation opens. */
export function Outreach() {
  return (
    <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-3 lg:-mb-20 lg:h-[calc(100dvh-104px)]">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2.5">
        <h1 className="text-lg leading-tight sm:text-xl"><Line w="w-28" /></h1>
        <Block className="order-last h-11 w-full sm:order-none sm:mx-auto sm:w-auto sm:max-w-[460px] sm:flex-1" />
        <Block className="order-last h-11 min-w-36 flex-1 sm:order-none sm:flex-none xl:hidden" />
        <Block className="ml-auto h-11 w-32 sm:ml-0" />
      </div>
      <div className="-mx-3 min-h-0 flex-1 overflow-hidden border-y border-line bg-surface sm:mx-0 sm:rounded-2xl sm:border-x lg:grid lg:grid-cols-[minmax(300px,380px)_minmax(0,1fr)] xl:grid-cols-[208px_minmax(300px,380px)_minmax(0,1fr)]">
        <div className="hidden space-y-0.5 border-r border-line bg-surface-raised p-2.5 text-[15px] xl:block">
          {times(6, (i) => <div key={i} className={`flex min-h-[42px] items-center rounded-xl px-3 ${i ? '' : 'bg-secondary/15'}`}><Line w="w-24" /></div>)}
          <div className="px-3 pb-1 pt-3.5 text-[13px]"><Line w="w-14" /></div>
          {times(4, (i) => <div key={i} className="flex min-h-[42px] items-center px-3"><Line w="w-28" /></div>)}
        </div>
        <div className="min-w-0 lg:border-r lg:border-line">
          <div className="border-b border-line py-2 pl-2.5 pr-2 text-[14px]"><Pills widths={['w-5', 'w-14', 'w-20']} className="h-9 rounded-full px-3.5" /></div>
          {times(8, (i) => (
            <div key={i} className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-x-3 border-b border-line px-3.5 py-3 text-[15px]">
              <Block className="row-span-3 h-10 w-10 rounded-full" />
              <Line w={uneven(i)} /><Line w={uneven(i + 2)} /><div className="text-[14px]"><Line w="w-5/6" /></div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function Settings() {
  return (
    <div className="mx-auto w-full max-w-[1600px]">
      <div className="mb-8 flex flex-col gap-5 md:flex-row md:items-end">
        <div className="mr-auto min-w-0">
          <div className="text-lg leading-tight sm:text-xl"><Line w="w-28" /></div>
          <div className="mt-0.5 text-xs"><Line w="w-20" /></div>
        </div>
        <Block className="h-11 w-40" />
      </div>
      <div className="flex flex-col gap-6 lg:flex-row">
        <div className="w-full shrink-0 lg:w-64">
          <div className={`space-y-5 p-3.5 ${bigCard}`}>
            {[3, 4, 6].map((n) => (
              <div key={n} className="flex flex-col gap-1">
                <div className="mb-1 pl-3 text-[13px]"><Line w="w-20" /></div>
                {times(n, (i) => <div key={i} className="flex items-center gap-2.5 px-3.5 py-2.5 text-xs"><Block className="h-4 w-4 shrink-0 rounded" /><Line w={uneven(i)} className="flex-1" /></div>)}
              </div>
            ))}
          </div>
        </div>
        <div className={`min-w-0 flex-1 p-5 sm:p-6 ${bigCard}`}>
          <div className="mb-8 border-b border-line pb-6"><div className="mb-1 text-xl"><Line w="w-24" /></div><div className="text-xs"><Line w="w-56" /></div></div>
          <div className="mb-8 flex items-center gap-6"><Block className="h-20 w-20 shrink-0 rounded-2xl" /><div className="text-xs"><Line w="w-16" /><Line w="w-44" /><Block className="mt-3 h-9 w-36" /></div></div>
          <div className="mb-8 grid grid-cols-1 gap-4 md:grid-cols-2"><Field /><Field /></div>
          <div className="max-w-xl space-y-4 border-t border-line pt-6"><div className="text-sm"><Line w="w-36" /></div><Field /><div className="grid gap-4 md:grid-cols-2"><Field /><Field /></div></div>
        </div>
      </div>
    </div>
  );
}

/** Any page without a shape of its own, and pages this person may not open. */
export function Plain() {
  return (
    <Page>
      <Header title="w-40" />
      <Panel><div className="space-y-2 text-xs">{times(8, (i) => <Line key={i} w={uneven(i)} />)}</div></Panel>
    </Page>
  );
}

/* Lead Gen: these sit under the tabs of app/lead-gen/layout.tsx. */

export function LeadGenTabs() {
  return (
    <div className="flex items-center gap-2 sm:gap-4">
      <div className="min-w-0 flex-1"><Pills widths={['w-20', 'w-20', 'w-28', 'w-14', 'w-10', 'w-12', 'w-16', 'w-20', 'w-16']} /></div>
      <div className="flex shrink-0 gap-1.5 sm:gap-2"><Block className="h-10 w-11 xl:w-24" /><Block className="h-10 w-11 xl:w-24" /><Block className="h-10 w-10" /></div>
    </div>
  );
}

function CenteredFigures({ count }: { count: 5 | 6 }) {
  return (
    <div className={`grid grid-cols-2 gap-2.5 sm:grid-cols-3 ${count === 5 ? 'lg:grid-cols-5' : 'lg:grid-cols-6'}`}>
      {times(count, (i) => (
        <div key={i} className={`flex flex-col items-center p-2.5 sm:p-3 ${card} ${i === 4 && count === 5 ? 'max-sm:col-span-2' : ''}`}>
          <Line w="w-24" />
          <div className="mt-0.5 text-xl"><Line w="w-12" /></div>
          <Line w="w-20" />
        </div>
      ))}
    </div>
  );
}

const leadGenTable = (columns: number) => (
  <div className={`overflow-hidden ${bigCard}`}>
    <div className="border-b border-line bg-surface-raised px-5 py-3 text-xs"><Line w="w-48" /></div>
    <Table columns={columns} lines={2} head="py-2.5" cell="py-3" />
  </div>
);

export function LeadGenList({ figures = 6, columns = 7, filters = 0 }: { figures?: 5 | 6; columns?: number; filters?: number }) {
  return (
    <div className="space-y-4 pb-6">
      <CenteredFigures count={figures} />
      <FilterBar className={`flex flex-col gap-3 p-3 lg:flex-row lg:items-center lg:justify-between lg:p-4 ${card}`} search="lg:flex-1" field="h-[46px] rounded-2xl">
        <div className="flex flex-wrap gap-2.5">{filters === 0 && <Block className="h-10 w-36" />}{times(filters, (i) => <Block key={i} className="h-10 w-44" />)}<Block className="h-10 w-44" /><Block className="h-10 w-40" /></div>
      </FilterBar>
      {leadGenTable(columns)}
    </div>
  );
}

export function LeadGenFinancials() {
  return (
    <div className="space-y-4 pb-6">
      <CenteredFigures count={6} />
      <div className={`flex flex-col justify-between gap-3 p-2.5 sm:flex-row sm:items-center lg:p-3 ${card}`}><Block className="h-11 w-full sm:w-[480px]" /><div className="flex gap-2"><Block className="h-10 w-32" /><Block className="h-10 w-32" /></div></div>
      {leadGenTable(6)}
    </div>
  );
}

export function LeadGenSettings() {
  return (
    <div className="space-y-4 pb-8">
      <CenteredFigures count={6} />
      <div className="flex flex-col justify-between gap-3 border-b border-line pb-2 sm:flex-row sm:items-center"><Block className="h-12 w-full sm:w-[480px]" /><div className="flex gap-2"><Block className="h-10 w-40" /><Block className="h-10 w-36" /></div></div>
      <div className={`space-y-6 p-6 lg:p-7 ${bigCard}`}>
        <div className="text-base"><Line w="w-56" /></div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">{times(3, (i) => <Field key={i} />)}</div>
        <div className="border-t border-line pt-5 text-base"><Line w="w-48" /></div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">{times(3, (i) => <Field key={i} />)}</div>
      </div>
    </div>
  );
}

export function LeadGenProspects() {
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[320px_minmax(0,1fr)] xl:grid-cols-[360px_minmax(0,1fr)]">
      <div className={`overflow-hidden lg:max-h-[calc(100dvh-104px)] ${card}`}>
        <div className="space-y-2.5 border-b border-line p-4">
          <div className="flex items-center gap-2 text-lg"><Line w="w-24" className="mr-auto" /><Block className="h-10 w-28" /><Block className="h-11 w-20" /></div>
          <Block className="h-11" />
          <div className="flex flex-wrap gap-2">{times(4, (i) => <Block key={i} className="h-10 w-32" />)}</div>
        </div>
        <div className="px-2.5 pb-4 pt-4 text-xs">
          {times(9, (i) => <div key={i} className="mb-0.5 px-3 py-2.5"><div className="flex justify-between gap-3"><Line w={uneven(i)} className="flex-1" /><Line w="w-14" /></div><Line w={uneven(i + 2)} /></div>)}
        </div>
      </div>
      <div className="hidden rounded-3xl border border-line bg-surface p-5 sm:p-7 lg:block">
        <div className="text-xl leading-tight sm:text-2xl"><Line w="w-64" /></div>
        <div className="mt-1 text-xs"><Line w="w-48" /></div>
        <div className="my-6 flex gap-1.5 text-xs">{times(5, (i) => <div key={i} className="flex-1"><Block className="mb-1.5 h-2 rounded-full" /><Line w="w-16" /></div>)}</div>
        <div className="my-6 grid gap-6 sm:grid-cols-2 xl:grid-cols-4">{times(4, (i) => <Field key={i} />)}</div>
        <div className="flex flex-wrap gap-2.5 border-t border-line pt-5"><Block className="h-12 w-60" /><Block className="h-11 w-24" /><Block className="h-11 w-32" /></div>
      </div>
    </div>
  );
}

export function FindLeads() {
  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-5">
      <Header title="w-28" note="w-96" long />
      <div className={`grid items-end gap-3 p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1.4fr)_minmax(0,0.8fr)_auto] ${card}`}>
        <Field /><Field /><Field /><Block className="h-11 w-full lg:w-36" />
      </div>
      <div className={`flex flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-5 ${card}`}><Block className="h-11 w-72" /><div className="text-xs"><Line w="w-48" /></div></div>
      <Pills widths={['w-14', 'w-20', 'w-20', 'w-24', 'w-14']} />
      <div className="grid items-start gap-5 lg:grid-cols-[340px_minmax(0,1fr)] xl:grid-cols-[400px_minmax(0,1fr)]">
        <div className={`p-2.5 text-xs ${card}`}>
          {times(7, (i) => <div key={i} className="mb-0.5 px-3 py-2.5"><div className="flex justify-between gap-3"><Line w={uneven(i)} className="flex-1" /><Line w="w-14" /></div><Line w="w-full" /><Line w={uneven(i + 2)} /></div>)}
        </div>
        <div className="hidden rounded-3xl border border-line bg-surface p-5 sm:p-7 lg:block">
          <div className="text-xl leading-tight sm:text-2xl"><Line w="w-64" /></div>
          <div className="mt-1 text-xs"><Line w="w-48" /></div>
          <Block className="mt-5 h-24 rounded-2xl" />
          <div className="mt-5 text-xs">{times(3, (i) => <Line key={i} w={uneven(i)} />)}</div>
          <div className="mt-5 grid gap-4 border-t border-line pt-5 sm:grid-cols-2"><Field /><Field /></div>
          <Block className="mt-4 h-11 w-44" />
        </div>
      </div>
    </div>
  );
}

export function LeadGenDashboard() {
  const head = <div className="mb-4 flex items-start gap-2.5"><Block className="mt-1 h-5 w-5 shrink-0 rounded-md" /><div className="min-w-0 flex-1 text-sm"><Line w="w-40" /><Line w="w-56" className="text-[13px]" /></div></div>;
  const panel = (className: string, body: React.ReactNode) => <div className={`min-w-0 p-5 ${bigCard} ${className}`}>{head}{body}</div>;
  const rows = (n: number, height: string) => <div className="space-y-2">{times(n, (i) => <div key={i} className={`flex items-center gap-3 rounded-2xl border border-line p-3 ${height}`}><Block className="h-8 w-8 shrink-0" /><div className="min-w-0 flex-1 text-[13px]"><Line w={uneven(i)} /><Line w={uneven(i + 2)} /></div></div>)}</div>;
  return (
    <div className="space-y-5 pb-12">
      <div className="flex flex-col justify-between gap-3 xl:flex-row xl:items-center"><Block className="h-10 w-full sm:w-96" /><div className="flex gap-2"><Block className="h-9 w-24" /><Block className="h-9 w-32" /><Block className="h-9 w-28" /></div></div>
      {panel('', <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">{times(5, (i) => <div key={i} className={`rounded-2xl border border-line p-3.5 text-[13px] ${i ? '' : 'col-span-2 sm:col-span-1'}`}><Line w="w-16" /><div className="mt-1 text-2xl leading-none"><Line w="w-10" /></div><Block className="mt-3 h-1.5 rounded-full" /><div className="mt-2"><Line w="w-24" /></div></div>)}</div>)}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">{panel('xl:col-span-2', rows(4, ''))}{panel('', rows(4, ''))}</div>
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">{panel('xl:col-span-2', <Chart className="h-64" />)}{panel('', <BarRows rows={6} />)}</div>
    </div>
  );
}
