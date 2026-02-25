'use client'

import React, { useState, useEffect, useCallback, useMemo } from 'react'
import { callAIAgent, AIAgentResponse } from '@/lib/aiAgent'
import { copyToClipboard } from '@/lib/clipboard'
import { cn } from '@/lib/utils'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import {
  FiBug,
  FiFileText,
  FiSettings,
  FiAlertTriangle,
  FiSearch,
  FiCopy,
  FiDownload,
  FiPlay,
  FiChevronDown,
  FiChevronUp,
  FiPlus,
  FiTrash2,
  FiClock,
  FiFilter,
  FiX,
  FiArrowUp,
  FiArrowDown,
  FiSlack,
  FiMail,
  FiActivity,
  FiAlertCircle,
  FiCheckCircle
} from 'react-icons/fi'

// ─── Types ───────────────────────────────────────────────────────────────────

interface TriagedBug {
  title: string
  sender: string
  severity: string
  priority: string
  summary: string
  keywords_found: string[]
  date: string
}

interface SeverityBreakdown {
  critical: number
  high: number
  medium: number
  low: number
}

interface ReportData {
  markdown: string
  generatedAt: string
  totalBugs: number
  severitySummary: SeverityBreakdown
}

interface KeywordMapping {
  severity: string
  keywords: string[]
}

interface AppSettings {
  gmailQuery: string
  slackChannel: string
  keywordMappings: KeywordMapping[]
}

// ─── Theme ───────────────────────────────────────────────────────────────────

const THEME_VARS = {
  '--background': '231 18% 14%',
  '--foreground': '60 30% 96%',
  '--card': '232 16% 18%',
  '--card-foreground': '60 30% 96%',
  '--primary': '265 89% 72%',
  '--primary-foreground': '0 0% 100%',
  '--secondary': '232 16% 24%',
  '--accent': '135 94% 60%',
  '--destructive': '0 100% 62%',
  '--muted': '232 16% 28%',
  '--muted-foreground': '228 10% 62%',
  '--border': '232 16% 28%',
  '--input': '232 16% 32%',
  '--ring': '265 89% 72%',
  '--radius': '0.875rem',
} as React.CSSProperties

// ─── Constants ───────────────────────────────────────────────────────────────

const MANAGER_AGENT_ID = '699ed4b3109bebe2cf4fa5fe'
const REPORT_AGENT_ID = '699ed4824ab37f316ab4a8ae'

const DEFAULT_SETTINGS: AppSettings = {
  gmailQuery: 'label:bugs OR subject:bug OR subject:error OR subject:crash',
  slackChannel: '#critical-bugs',
  keywordMappings: [
    { severity: 'Critical', keywords: ['crash', 'data loss', 'security breach', 'outage', 'production down'] },
    { severity: 'High', keywords: ['timeout', 'memory leak', 'performance degradation', 'authentication failure'] },
    { severity: 'Medium', keywords: ['UI bug', 'slow response', 'incorrect display', 'minor data issue'] },
    { severity: 'Low', keywords: ['cosmetic', 'typo', 'alignment', 'color mismatch', 'tooltip missing'] },
  ],
}

const SAMPLE_BUGS: TriagedBug[] = [
  { title: 'Production database connection pool exhausted', sender: 'ops-alerts@company.com', severity: 'Critical', priority: 'P0', summary: 'The primary database connection pool is exhausted causing 503 errors across all services. Users unable to log in or access data.', keywords_found: ['production down', 'outage'], date: '2026-02-25T08:15:00Z' },
  { title: 'Memory leak in payment processing service', sender: 'monitoring@company.com', severity: 'High', priority: 'P1', summary: 'Payment processing microservice shows steadily increasing memory usage over 24h. Current usage at 92% with potential OOM kill imminent.', keywords_found: ['memory leak', 'performance degradation'], date: '2026-02-25T07:30:00Z' },
  { title: 'Authentication token refresh fails intermittently', sender: 'qa-team@company.com', severity: 'High', priority: 'P1', summary: 'Users are randomly logged out when their auth tokens expire. Token refresh endpoint returns 500 errors approximately 15% of the time.', keywords_found: ['authentication failure', 'timeout'], date: '2026-02-24T16:45:00Z' },
  { title: 'Dashboard chart tooltip shows wrong date format', sender: 'product@company.com', severity: 'Medium', priority: 'P2', summary: 'The analytics dashboard chart tooltips display dates in US format instead of the user locale setting. Affects readability for international users.', keywords_found: ['UI bug', 'incorrect display'], date: '2026-02-24T14:20:00Z' },
  { title: 'Typo in password reset email template', sender: 'support@company.com', severity: 'Low', priority: 'P3', summary: 'The password reset email contains a typo: "Click hear to reset" instead of "Click here to reset". Noticed by multiple customers.', keywords_found: ['typo', 'cosmetic'], date: '2026-02-24T11:00:00Z' },
]

const SAMPLE_BREAKDOWN: SeverityBreakdown = { critical: 1, high: 2, medium: 1, low: 1 }

// ─── Helpers ─────────────────────────────────────────────────────────────────

function parseAgentData(result: AIAgentResponse): Record<string, any> | null {
  if (!result?.success) return null
  let data: any = result?.response?.result
  if (typeof data === 'string') {
    try { data = JSON.parse(data) } catch { return null }
  }
  if (data?.result && typeof data.result === 'object') {
    data = data.result
  }
  return data
}

function getSeverityColor(severity: string): string {
  const s = (severity ?? '').toLowerCase()
  if (s === 'critical') return 'bg-[hsl(0,100%,62%)] text-white'
  if (s === 'high') return 'bg-[hsl(31,100%,65%)] text-black'
  if (s === 'medium') return 'bg-[hsl(50,100%,55%)] text-black'
  if (s === 'low') return 'bg-[hsl(135,94%,60%)] text-black'
  return 'bg-[hsl(232,16%,28%)] text-[hsl(60,30%,96%)]'
}

function getPriorityColor(priority: string): string {
  const p = (priority ?? '').toLowerCase()
  if (p === 'p0') return 'border-[hsl(0,100%,62%)] text-[hsl(0,100%,62%)]'
  if (p === 'p1') return 'border-[hsl(31,100%,65%)] text-[hsl(31,100%,65%)]'
  if (p === 'p2') return 'border-[hsl(50,100%,55%)] text-[hsl(50,100%,55%)]'
  if (p === 'p3') return 'border-[hsl(135,94%,60%)] text-[hsl(135,94%,60%)]'
  return 'border-[hsl(232,16%,28%)] text-[hsl(228,10%,62%)]'
}

function formatDate(dateStr: string): string {
  if (!dateStr) return '--'
  try {
    const d = new Date(dateStr)
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
  } catch {
    return dateStr
  }
}

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-2">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### '))
          return <h4 key={i} className="font-semibold text-sm mt-3 mb-1 text-[hsl(60,30%,96%)]">{line.slice(4)}</h4>
        if (line.startsWith('## '))
          return <h3 key={i} className="font-semibold text-base mt-3 mb-1 text-[hsl(60,30%,96%)]">{line.slice(3)}</h3>
        if (line.startsWith('# '))
          return <h2 key={i} className="font-bold text-lg mt-4 mb-2 text-[hsl(60,30%,96%)]">{line.slice(2)}</h2>
        if (line.startsWith('- ') || line.startsWith('* '))
          return <li key={i} className="ml-4 list-disc text-sm text-[hsl(228,10%,62%)]">{formatInlineText(line.slice(2))}</li>
        if (/^\d+\.\s/.test(line))
          return <li key={i} className="ml-4 list-decimal text-sm text-[hsl(228,10%,62%)]">{formatInlineText(line.replace(/^\d+\.\s/, ''))}</li>
        if (line.startsWith('---') || line.startsWith('***'))
          return <Separator key={i} className="bg-[hsl(232,16%,28%)] my-2" />
        if (!line.trim()) return <div key={i} className="h-1" />
        return <p key={i} className="text-sm text-[hsl(228,10%,62%)]">{formatInlineText(line)}</p>
      })}
    </div>
  )
}

function formatInlineText(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? <strong key={i} className="font-semibold text-[hsl(60,30%,96%)]">{part}</strong> : part
  )
}

// ─── ErrorBoundary ───────────────────────────────────────────────────────────

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, error: '' }
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error: error.message }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center" style={{ background: 'hsl(231,18%,14%)', color: 'hsl(60,30%,96%)' }}>
          <div className="text-center p-8 max-w-md">
            <h2 className="text-xl font-semibold mb-2">Something went wrong</h2>
            <p className="text-sm mb-4" style={{ color: 'hsl(228,10%,62%)' }}>{this.state.error}</p>
            <button onClick={() => this.setState({ hasError: false, error: '' })}
              className="px-4 py-2 rounded-[0.875rem] text-sm text-white" style={{ background: 'hsl(265,89%,72%)' }}>
              Try again
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

// ─── Loading Spinner ─────────────────────────────────────────────────────────

function Spinner() {
  return (
    <svg className="animate-spin h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
    </svg>
  )
}

// ─── Stat Card ───────────────────────────────────────────────────────────────

function StatCard({ label, value, icon, bgClass }: { label: string; value: number; icon: React.ReactNode; bgClass: string }) {
  return (
    <Card className="border-[hsl(232,16%,28%)] bg-[hsl(232,16%,18%)] shadow-xl rounded-[0.875rem]">
      <CardContent className="p-5 flex items-center gap-4">
        <div className={cn('flex items-center justify-center w-12 h-12 rounded-[0.875rem]', bgClass)}>
          {icon}
        </div>
        <div>
          <p className="text-sm text-[hsl(228,10%,62%)] tracking-tight">{label}</p>
          <p className="text-2xl font-bold text-[hsl(60,30%,96%)] tracking-tight">{value}</p>
        </div>
      </CardContent>
    </Card>
  )
}

// ─── Agent Status Panel ──────────────────────────────────────────────────────

function AgentStatusPanel({ activeAgentId }: { activeAgentId: string | null }) {
  const agents = [
    { id: MANAGER_AGENT_ID, name: 'Bug Triage Manager', desc: 'Orchestrates fetch, classify, alert' },
    { id: REPORT_AGENT_ID, name: 'Report Generator', desc: 'Generates markdown reports' },
  ]
  return (
    <Card className="border-[hsl(232,16%,28%)] bg-[hsl(232,16%,18%)] shadow-xl rounded-[0.875rem]">
      <CardHeader className="pb-3 px-4 pt-4">
        <CardTitle className="text-xs font-semibold text-[hsl(60,30%,96%)] flex items-center gap-2">
          <FiActivity className="w-3.5 h-3.5 text-[hsl(265,89%,72%)]" />
          Agents
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2.5 px-4 pb-4">
        {agents.map((agent) => (
          <div key={agent.id} className="flex items-start gap-2.5">
            <div className={cn('w-2 h-2 rounded-full mt-1 flex-shrink-0', activeAgentId === agent.id ? 'bg-[hsl(135,94%,60%)] animate-pulse' : 'bg-[hsl(232,16%,28%)]')} />
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-[hsl(60,30%,96%)] tracking-tight truncate">{agent.name}</p>
              <p className="text-[10px] text-[hsl(228,10%,62%)] truncate">{agent.desc}</p>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}

// ─── Dashboard Screen ────────────────────────────────────────────────────────

function DashboardScreen({
  triagedBugs,
  severityBreakdown,
  isTriaging,
  lastTriageTime,
  onRunTriage,
  errorMsg,
}: {
  triagedBugs: TriagedBug[]
  severityBreakdown: SeverityBreakdown
  isTriaging: boolean
  lastTriageTime: string
  onRunTriage: () => void
  errorMsg: string
}) {
  const [searchQuery, setSearchQuery] = useState('')
  const [filterSeverity, setFilterSeverity] = useState('all')
  const [filterPriority, setFilterPriority] = useState('all')
  const [sortField, setSortField] = useState<'title' | 'severity' | 'priority' | 'date' | 'sender'>('date')
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc')
  const [expandedRow, setExpandedRow] = useState<number | null>(null)

  const sevOrder: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 }
  const prioOrder: Record<string, number> = { p0: 0, p1: 1, p2: 2, p3: 3 }

  const filteredBugs = useMemo(() => {
    let bugs = Array.isArray(triagedBugs) ? [...triagedBugs] : []
    if (searchQuery) {
      const q = searchQuery.toLowerCase()
      bugs = bugs.filter((b) =>
        (b?.title ?? '').toLowerCase().includes(q) ||
        (b?.sender ?? '').toLowerCase().includes(q) ||
        (b?.summary ?? '').toLowerCase().includes(q) ||
        (Array.isArray(b?.keywords_found) ? b.keywords_found : []).some((k) => (k ?? '').toLowerCase().includes(q))
      )
    }
    if (filterSeverity !== 'all') {
      bugs = bugs.filter((b) => (b?.severity ?? '').toLowerCase() === filterSeverity.toLowerCase())
    }
    if (filterPriority !== 'all') {
      bugs = bugs.filter((b) => (b?.priority ?? '').toLowerCase() === filterPriority.toLowerCase())
    }
    bugs.sort((a, b) => {
      let cmp = 0
      if (sortField === 'title') cmp = (a?.title ?? '').localeCompare(b?.title ?? '')
      else if (sortField === 'sender') cmp = (a?.sender ?? '').localeCompare(b?.sender ?? '')
      else if (sortField === 'severity') cmp = (sevOrder[(a?.severity ?? '').toLowerCase()] ?? 9) - (sevOrder[(b?.severity ?? '').toLowerCase()] ?? 9)
      else if (sortField === 'priority') cmp = (prioOrder[(a?.priority ?? '').toLowerCase()] ?? 9) - (prioOrder[(b?.priority ?? '').toLowerCase()] ?? 9)
      else if (sortField === 'date') cmp = new Date(a?.date ?? 0).getTime() - new Date(b?.date ?? 0).getTime()
      return sortDirection === 'desc' ? -cmp : cmp
    })
    return bugs
  }, [triagedBugs, searchQuery, filterSeverity, filterPriority, sortField, sortDirection])

  const toggleSort = (field: typeof sortField) => {
    if (sortField === field) {
      setSortDirection((d) => (d === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortField(field)
      setSortDirection('desc')
    }
  }

  function SortIndicator({ field }: { field: typeof sortField }) {
    if (sortField !== field) return <FiArrowDown className="w-3 h-3 opacity-30" />
    return sortDirection === 'asc' ? <FiArrowUp className="w-3 h-3 text-[hsl(265,89%,72%)]" /> : <FiArrowDown className="w-3 h-3 text-[hsl(265,89%,72%)]" />
  }

  const total = (severityBreakdown?.critical ?? 0) + (severityBreakdown?.high ?? 0) + (severityBreakdown?.medium ?? 0) + (severityBreakdown?.low ?? 0)

  return (
    <div className="space-y-6">
      {/* Header row */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[hsl(60,30%,96%)] tracking-tight">Bug Dashboard</h2>
          {lastTriageTime && (
            <p className="text-xs text-[hsl(228,10%,62%)] flex items-center gap-1 mt-1">
              <FiClock className="w-3 h-3" />
              Last triage: {formatDate(lastTriageTime)}
            </p>
          )}
        </div>
        <Button
          onClick={onRunTriage}
          disabled={isTriaging}
          className="bg-[hsl(265,89%,72%)] hover:bg-[hsl(265,89%,65%)] text-white rounded-[0.875rem] shadow-xl font-medium tracking-tight"
        >
          {isTriaging ? (
            <>
              <Spinner />
              <span className="ml-2">Running Triage...</span>
            </>
          ) : (
            <>
              <FiPlay className="mr-2 h-4 w-4" />
              Run Triage
            </>
          )}
        </Button>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-[0.875rem] bg-[hsl(0,100%,62%)] bg-opacity-15 border border-[hsl(0,100%,62%)] border-opacity-30 text-[hsl(0,100%,62%)] text-sm flex items-center gap-2">
          <FiAlertCircle className="w-4 h-4 flex-shrink-0" />
          {errorMsg}
        </div>
      )}

      {/* Stat cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Total Bugs" value={total} icon={<FiBug className="w-5 h-5 text-[hsl(265,89%,72%)]" />} bgClass="bg-[hsl(265,89%,72%)] bg-opacity-15" />
        <StatCard label="Critical" value={severityBreakdown?.critical ?? 0} icon={<FiAlertTriangle className="w-5 h-5 text-[hsl(0,100%,62%)]" />} bgClass="bg-[hsl(0,100%,62%)] bg-opacity-15" />
        <StatCard label="High" value={severityBreakdown?.high ?? 0} icon={<FiAlertCircle className="w-5 h-5 text-[hsl(31,100%,65%)]" />} bgClass="bg-[hsl(31,100%,65%)] bg-opacity-15" />
        <StatCard label="Medium + Low" value={(severityBreakdown?.medium ?? 0) + (severityBreakdown?.low ?? 0)} icon={<FiCheckCircle className="w-5 h-5 text-[hsl(135,94%,60%)]" />} bgClass="bg-[hsl(135,94%,60%)] bg-opacity-15" />
      </div>

      {/* Filter bar */}
      <Card className="border-[hsl(232,16%,28%)] bg-[hsl(232,16%,18%)] shadow-xl rounded-[0.875rem]">
        <CardContent className="p-4">
          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
            <div className="relative flex-1">
              <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[hsl(228,10%,62%)]" />
              <Input
                placeholder="Search bugs by title, sender, or keyword..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 bg-[hsl(232,16%,32%)] border-[hsl(232,16%,28%)] text-[hsl(60,30%,96%)] placeholder:text-[hsl(228,10%,62%)] rounded-[0.875rem]"
              />
              {searchQuery && (
                <button onClick={() => setSearchQuery('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-[hsl(228,10%,62%)] hover:text-[hsl(60,30%,96%)]">
                  <FiX className="w-4 h-4" />
                </button>
              )}
            </div>
            <div className="flex gap-2 flex-shrink-0">
              <Select value={filterSeverity} onValueChange={setFilterSeverity}>
                <SelectTrigger className="w-[140px] bg-[hsl(232,16%,32%)] border-[hsl(232,16%,28%)] text-[hsl(60,30%,96%)] rounded-[0.875rem]">
                  <SelectValue placeholder="Severity" />
                </SelectTrigger>
                <SelectContent className="bg-[hsl(232,16%,18%)] border-[hsl(232,16%,28%)] text-[hsl(60,30%,96%)]">
                  <SelectItem value="all">All Severity</SelectItem>
                  <SelectItem value="critical">Critical</SelectItem>
                  <SelectItem value="high">High</SelectItem>
                  <SelectItem value="medium">Medium</SelectItem>
                  <SelectItem value="low">Low</SelectItem>
                </SelectContent>
              </Select>
              <Select value={filterPriority} onValueChange={setFilterPriority}>
                <SelectTrigger className="w-[130px] bg-[hsl(232,16%,32%)] border-[hsl(232,16%,28%)] text-[hsl(60,30%,96%)] rounded-[0.875rem]">
                  <SelectValue placeholder="Priority" />
                </SelectTrigger>
                <SelectContent className="bg-[hsl(232,16%,18%)] border-[hsl(232,16%,28%)] text-[hsl(60,30%,96%)]">
                  <SelectItem value="all">All Priority</SelectItem>
                  <SelectItem value="p0">P0</SelectItem>
                  <SelectItem value="p1">P1</SelectItem>
                  <SelectItem value="p2">P2</SelectItem>
                  <SelectItem value="p3">P3</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Bug table */}
      <Card className="border-[hsl(232,16%,28%)] bg-[hsl(232,16%,18%)] shadow-xl rounded-[0.875rem] overflow-hidden">
        {filteredBugs.length === 0 ? (
          <div className="py-16 flex flex-col items-center justify-center text-center px-4">
            <div className="w-16 h-16 rounded-full bg-[hsl(232,16%,24%)] flex items-center justify-center mb-4">
              <FiBug className="w-7 h-7 text-[hsl(228,10%,62%)]" />
            </div>
            <p className="text-[hsl(60,30%,96%)] font-medium tracking-tight mb-1">No bugs triaged yet</p>
            <p className="text-sm text-[hsl(228,10%,62%)]">Click &quot;Run Triage&quot; to fetch and classify bug reports from Gmail</p>
          </div>
        ) : (
          <ScrollArea className="w-full">
            <div className="min-w-[700px]">
              <Table>
                <TableHeader>
                  <TableRow className="border-[hsl(232,16%,28%)] hover:bg-transparent">
                    <TableHead className="text-[hsl(228,10%,62%)] cursor-pointer select-none whitespace-nowrap" onClick={() => toggleSort('title')}>
                      <span className="flex items-center gap-1">Title <SortIndicator field="title" /></span>
                    </TableHead>
                    <TableHead className="text-[hsl(228,10%,62%)] cursor-pointer select-none whitespace-nowrap" onClick={() => toggleSort('sender')}>
                      <span className="flex items-center gap-1">Sender <SortIndicator field="sender" /></span>
                    </TableHead>
                    <TableHead className="text-[hsl(228,10%,62%)] cursor-pointer select-none whitespace-nowrap" onClick={() => toggleSort('severity')}>
                      <span className="flex items-center gap-1">Severity <SortIndicator field="severity" /></span>
                    </TableHead>
                    <TableHead className="text-[hsl(228,10%,62%)] cursor-pointer select-none whitespace-nowrap" onClick={() => toggleSort('priority')}>
                      <span className="flex items-center gap-1">Priority <SortIndicator field="priority" /></span>
                    </TableHead>
                    <TableHead className="text-[hsl(228,10%,62%)] cursor-pointer select-none whitespace-nowrap" onClick={() => toggleSort('date')}>
                      <span className="flex items-center gap-1">Date <SortIndicator field="date" /></span>
                    </TableHead>
                    <TableHead className="text-[hsl(228,10%,62%)]">Summary</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredBugs.map((bug, idx) => (
                    <React.Fragment key={idx}>
                      <TableRow
                        className="border-[hsl(232,16%,28%)] hover:bg-[hsl(232,16%,24%)] transition-colors cursor-pointer"
                        onClick={() => setExpandedRow(expandedRow === idx ? null : idx)}
                      >
                        <TableCell className="text-[hsl(60,30%,96%)] font-medium text-sm max-w-[220px]">
                          <p className="truncate">{bug?.title ?? '--'}</p>
                        </TableCell>
                        <TableCell className="text-sm text-[hsl(228,10%,62%)] max-w-[160px]">
                          <p className="truncate">{bug?.sender ?? '--'}</p>
                        </TableCell>
                        <TableCell>
                          <Badge className={cn('rounded-full text-xs font-medium px-2.5 py-0.5 border-0', getSeverityColor(bug?.severity ?? ''))}>{bug?.severity ?? '--'}</Badge>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className={cn('rounded-full text-xs font-medium px-2.5 py-0.5', getPriorityColor(bug?.priority ?? ''))}>{bug?.priority ?? '--'}</Badge>
                        </TableCell>
                        <TableCell className="text-sm text-[hsl(228,10%,62%)] whitespace-nowrap">{formatDate(bug?.date ?? '')}</TableCell>
                        <TableCell className="text-sm text-[hsl(228,10%,62%)] max-w-[260px]">
                          <p className="truncate">{bug?.summary ?? '--'}</p>
                        </TableCell>
                      </TableRow>
                      {expandedRow === idx && (
                        <TableRow className="border-[hsl(232,16%,28%)] bg-[hsl(232,16%,22%)]">
                          <TableCell colSpan={6} className="p-4">
                            <div className="space-y-3">
                              <div>
                                <p className="text-xs font-medium text-[hsl(265,89%,72%)] mb-1">Full Summary</p>
                                <p className="text-sm text-[hsl(228,10%,62%)] leading-relaxed">{bug?.summary ?? '--'}</p>
                              </div>
                              {Array.isArray(bug?.keywords_found) && bug.keywords_found.length > 0 && (
                                <div>
                                  <p className="text-xs font-medium text-[hsl(265,89%,72%)] mb-1">Keywords Found</p>
                                  <div className="flex flex-wrap gap-1.5">
                                    {bug.keywords_found.map((kw, ki) => (
                                      <span key={ki} className="text-xs px-2 py-0.5 rounded-full bg-[hsl(232,16%,28%)] text-[hsl(191,97%,70%)]">{kw}</span>
                                    ))}
                                  </div>
                                </div>
                              )}
                              <div className="flex gap-4 text-xs text-[hsl(228,10%,62%)]">
                                <span>Sender: <span className="text-[hsl(60,30%,96%)]">{bug?.sender ?? '--'}</span></span>
                                <span>Date: <span className="text-[hsl(60,30%,96%)]">{formatDate(bug?.date ?? '')}</span></span>
                              </div>
                            </div>
                          </TableCell>
                        </TableRow>
                      )}
                    </React.Fragment>
                  ))}
                </TableBody>
              </Table>
            </div>
          </ScrollArea>
        )}
      </Card>
    </div>
  )
}

// ─── Reports Screen ──────────────────────────────────────────────────────────

function ReportsScreen({
  reportData,
  isGenerating,
  onGenerate,
  hasTriagedBugs,
  errorMsg,
}: {
  reportData: ReportData | null
  isGenerating: boolean
  onGenerate: () => void
  hasTriagedBugs: boolean
  errorMsg: string
}) {
  const [copied, setCopied] = useState(false)

  const handleCopy = async () => {
    if (reportData?.markdown) {
      const ok = await copyToClipboard(reportData.markdown)
      if (ok) {
        setCopied(true)
        setTimeout(() => setCopied(false), 2000)
      }
    }
  }

  const handleDownload = () => {
    if (!reportData?.markdown) return
    const blob = new Blob([reportData.markdown], { type: 'text/markdown' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `triage-report-${(reportData.generatedAt ?? '').slice(0, 10) || 'report'}.md`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[hsl(60,30%,96%)] tracking-tight">Triage Reports</h2>
          <p className="text-xs text-[hsl(228,10%,62%)] mt-1">Generate structured reports from triaged bug data</p>
        </div>
        <Button
          onClick={onGenerate}
          disabled={isGenerating || !hasTriagedBugs}
          className="bg-[hsl(265,89%,72%)] hover:bg-[hsl(265,89%,65%)] text-white rounded-[0.875rem] shadow-xl font-medium tracking-tight"
        >
          {isGenerating ? (
            <>
              <Spinner />
              <span className="ml-2">Generating...</span>
            </>
          ) : (
            <>
              <FiFileText className="mr-2 h-4 w-4" />
              Generate Report
            </>
          )}
        </Button>
      </div>

      {!hasTriagedBugs && !reportData && (
        <Card className="border-[hsl(232,16%,28%)] bg-[hsl(232,16%,18%)] shadow-xl rounded-[0.875rem]">
          <div className="py-16 flex flex-col items-center justify-center text-center px-4">
            <div className="w-16 h-16 rounded-full bg-[hsl(232,16%,24%)] flex items-center justify-center mb-4">
              <FiFileText className="w-7 h-7 text-[hsl(228,10%,62%)]" />
            </div>
            <p className="text-[hsl(60,30%,96%)] font-medium tracking-tight mb-1">No report generated yet</p>
            <p className="text-sm text-[hsl(228,10%,62%)]">Run a triage first, then generate a report from the classified bugs</p>
          </div>
        </Card>
      )}

      {hasTriagedBugs && !reportData && !isGenerating && (
        <Card className="border-[hsl(232,16%,28%)] bg-[hsl(232,16%,18%)] shadow-xl rounded-[0.875rem]">
          <div className="py-12 flex flex-col items-center justify-center text-center px-4">
            <div className="w-14 h-14 rounded-full bg-[hsl(265,89%,72%)] bg-opacity-15 flex items-center justify-center mb-4">
              <FiFileText className="w-6 h-6 text-[hsl(265,89%,72%)]" />
            </div>
            <p className="text-[hsl(60,30%,96%)] font-medium tracking-tight mb-1">Ready to generate report</p>
            <p className="text-sm text-[hsl(228,10%,62%)]">Click &quot;Generate Report&quot; to create a structured triage summary</p>
          </div>
        </Card>
      )}

      {errorMsg && (
        <div className="p-3 rounded-[0.875rem] bg-[hsl(0,100%,62%)] bg-opacity-15 border border-[hsl(0,100%,62%)] border-opacity-30 text-[hsl(0,100%,62%)] text-sm flex items-center gap-2">
          <FiAlertCircle className="w-4 h-4 flex-shrink-0" />
          {errorMsg}
        </div>
      )}

      {reportData && (
        <>
          {/* Report summary cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="border-[hsl(232,16%,28%)] bg-[hsl(232,16%,18%)] rounded-[0.875rem] p-4">
              <p className="text-xs text-[hsl(228,10%,62%)]">Generated At</p>
              <p className="text-sm font-medium text-[hsl(60,30%,96%)] mt-1">{formatDate(reportData.generatedAt)}</p>
            </Card>
            <Card className="border-[hsl(232,16%,28%)] bg-[hsl(232,16%,18%)] rounded-[0.875rem] p-4">
              <p className="text-xs text-[hsl(228,10%,62%)]">Total Analyzed</p>
              <p className="text-sm font-medium text-[hsl(60,30%,96%)] mt-1">{reportData.totalBugs}</p>
            </Card>
            <Card className="border-[hsl(232,16%,28%)] bg-[hsl(232,16%,18%)] rounded-[0.875rem] p-4">
              <p className="text-xs text-[hsl(228,10%,62%)]">Critical / High</p>
              <p className="text-sm font-medium mt-1">
                <span className="text-[hsl(0,100%,62%)]">{reportData.severitySummary?.critical ?? 0}</span>
                <span className="text-[hsl(228,10%,62%)]"> / </span>
                <span className="text-[hsl(31,100%,65%)]">{reportData.severitySummary?.high ?? 0}</span>
              </p>
            </Card>
            <Card className="border-[hsl(232,16%,28%)] bg-[hsl(232,16%,18%)] rounded-[0.875rem] p-4">
              <p className="text-xs text-[hsl(228,10%,62%)]">Medium / Low</p>
              <p className="text-sm font-medium mt-1">
                <span className="text-[hsl(50,100%,55%)]">{reportData.severitySummary?.medium ?? 0}</span>
                <span className="text-[hsl(228,10%,62%)]"> / </span>
                <span className="text-[hsl(135,94%,60%)]">{reportData.severitySummary?.low ?? 0}</span>
              </p>
            </Card>
          </div>

          {/* Report content */}
          <Card className="border-[hsl(232,16%,28%)] bg-[hsl(232,16%,18%)] shadow-xl rounded-[0.875rem]">
            <CardHeader className="pb-3 flex flex-row items-center justify-between">
              <CardTitle className="text-sm font-semibold text-[hsl(60,30%,96%)]">Report Content</CardTitle>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={handleCopy} className="border-[hsl(232,16%,28%)] bg-[hsl(232,16%,24%)] text-[hsl(60,30%,96%)] hover:bg-[hsl(232,16%,32%)] rounded-[0.875rem] h-8">
                  {copied ? <FiCheckCircle className="mr-1.5 h-3.5 w-3.5 text-[hsl(135,94%,60%)]" /> : <FiCopy className="mr-1.5 h-3.5 w-3.5" />}
                  {copied ? 'Copied' : 'Copy'}
                </Button>
                <Button variant="outline" size="sm" onClick={handleDownload} className="border-[hsl(232,16%,28%)] bg-[hsl(232,16%,24%)] text-[hsl(60,30%,96%)] hover:bg-[hsl(232,16%,32%)] rounded-[0.875rem] h-8">
                  <FiDownload className="mr-1.5 h-3.5 w-3.5" />
                  Download
                </Button>
              </div>
            </CardHeader>
            <Separator className="bg-[hsl(232,16%,28%)]" />
            <CardContent className="pt-4">
              <ScrollArea className="max-h-[500px]">
                <div className="pr-4">
                  {renderMarkdown(reportData.markdown)}
                </div>
              </ScrollArea>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  )
}

// ─── Settings Screen ─────────────────────────────────────────────────────────

function SettingsScreen({
  settings,
  onSave,
}: {
  settings: AppSettings
  onSave: (s: AppSettings) => void
}) {
  const [local, setLocal] = useState<AppSettings>(settings)
  const [saved, setSaved] = useState(false)
  const [keywordsOpen, setKeywordsOpen] = useState(false)

  useEffect(() => {
    setLocal(settings)
  }, [settings])

  const handleSave = () => {
    onSave(local)
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  const updateKeyword = (sevIndex: number, kwIndex: number, value: string) => {
    setLocal((prev) => {
      const newMappings = (Array.isArray(prev.keywordMappings) ? prev.keywordMappings : []).map((m, si) => {
        if (si !== sevIndex) return m
        const newKws = Array.isArray(m.keywords) ? [...m.keywords] : []
        newKws[kwIndex] = value
        return { ...m, keywords: newKws }
      })
      return { ...prev, keywordMappings: newMappings }
    })
  }

  const addKeyword = (sevIndex: number) => {
    setLocal((prev) => {
      const newMappings = (Array.isArray(prev.keywordMappings) ? prev.keywordMappings : []).map((m, si) => {
        if (si !== sevIndex) return m
        return { ...m, keywords: [...(Array.isArray(m.keywords) ? m.keywords : []), ''] }
      })
      return { ...prev, keywordMappings: newMappings }
    })
  }

  const removeKeyword = (sevIndex: number, kwIndex: number) => {
    setLocal((prev) => {
      const newMappings = (Array.isArray(prev.keywordMappings) ? prev.keywordMappings : []).map((m, si) => {
        if (si !== sevIndex) return m
        return { ...m, keywords: (Array.isArray(m.keywords) ? m.keywords : []).filter((_, ki) => ki !== kwIndex) }
      })
      return { ...prev, keywordMappings: newMappings }
    })
  }

  const mappings = Array.isArray(local.keywordMappings) ? local.keywordMappings : []

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h2 className="text-xl font-bold text-[hsl(60,30%,96%)] tracking-tight">Settings</h2>
        <p className="text-xs text-[hsl(228,10%,62%)] mt-1">Configure triage parameters and keyword mappings</p>
      </div>

      {/* Gmail Config */}
      <Card className="border-[hsl(232,16%,28%)] bg-[hsl(232,16%,18%)] shadow-xl rounded-[0.875rem]">
        <CardHeader>
          <CardTitle className="text-sm font-semibold text-[hsl(60,30%,96%)] flex items-center gap-2">
            <FiMail className="w-4 h-4 text-[hsl(191,97%,70%)]" />
            Gmail Configuration
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label className="text-xs text-[hsl(228,10%,62%)] mb-1.5 block">Gmail Search Query</Label>
            <Input
              value={local.gmailQuery}
              onChange={(e) => setLocal((prev) => ({ ...prev, gmailQuery: e.target.value }))}
              placeholder="label:bugs OR subject:bug OR subject:error"
              className="bg-[hsl(232,16%,32%)] border-[hsl(232,16%,28%)] text-[hsl(60,30%,96%)] placeholder:text-[hsl(228,10%,62%)] rounded-[0.875rem] font-mono text-sm"
            />
            <p className="text-[10px] text-[hsl(228,10%,62%)] mt-1">Gmail search syntax supported (label:, subject:, from:, etc.)</p>
          </div>
        </CardContent>
      </Card>

      {/* Slack Config */}
      <Card className="border-[hsl(232,16%,28%)] bg-[hsl(232,16%,18%)] shadow-xl rounded-[0.875rem]">
        <CardHeader>
          <CardTitle className="text-sm font-semibold text-[hsl(60,30%,96%)] flex items-center gap-2">
            <FiSlack className="w-4 h-4 text-[hsl(326,100%,68%)]" />
            Slack Configuration
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div>
            <Label className="text-xs text-[hsl(228,10%,62%)] mb-1.5 block">Alert Channel</Label>
            <Input
              value={local.slackChannel}
              onChange={(e) => setLocal((prev) => ({ ...prev, slackChannel: e.target.value }))}
              placeholder="#critical-bugs"
              className="bg-[hsl(232,16%,32%)] border-[hsl(232,16%,28%)] text-[hsl(60,30%,96%)] placeholder:text-[hsl(228,10%,62%)] rounded-[0.875rem] font-mono text-sm"
            />
            <p className="text-[10px] text-[hsl(228,10%,62%)] mt-1">Critical severity bugs will trigger alerts to this Slack channel</p>
          </div>
        </CardContent>
      </Card>

      {/* Keyword Mappings */}
      <Card className="border-[hsl(232,16%,28%)] bg-[hsl(232,16%,18%)] shadow-xl rounded-[0.875rem]">
        <Collapsible open={keywordsOpen} onOpenChange={setKeywordsOpen}>
          <CollapsibleTrigger asChild>
            <CardHeader className="cursor-pointer">
              <div className="flex items-center justify-between w-full">
                <CardTitle className="text-sm font-semibold text-[hsl(60,30%,96%)] flex items-center gap-2">
                  <FiFilter className="w-4 h-4 text-[hsl(31,100%,65%)]" />
                  Severity Keyword Mappings
                </CardTitle>
                {keywordsOpen ? <FiChevronUp className="w-4 h-4 text-[hsl(228,10%,62%)]" /> : <FiChevronDown className="w-4 h-4 text-[hsl(228,10%,62%)]" />}
              </div>
            </CardHeader>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <CardContent className="space-y-5 pt-0">
              {mappings.map((mapping, si) => (
                <div key={si}>
                  <div className="flex items-center gap-2 mb-2">
                    <Badge className={cn('rounded-full text-xs font-medium px-2.5 border-0', getSeverityColor(mapping?.severity ?? ''))}>{mapping?.severity ?? 'Unknown'}</Badge>
                    <span className="text-xs text-[hsl(228,10%,62%)]">keywords</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {(Array.isArray(mapping?.keywords) ? mapping.keywords : []).map((kw, ki) => (
                      <div key={ki} className="flex items-center gap-1">
                        <Input
                          value={kw ?? ''}
                          onChange={(e) => updateKeyword(si, ki, e.target.value)}
                          className="w-[160px] h-8 text-xs bg-[hsl(232,16%,32%)] border-[hsl(232,16%,28%)] text-[hsl(60,30%,96%)] rounded-[0.875rem]"
                        />
                        <button onClick={() => removeKeyword(si, ki)} className="p-1 text-[hsl(228,10%,62%)] hover:text-[hsl(0,100%,62%)] transition-colors">
                          <FiTrash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                    <button onClick={() => addKeyword(si)} className="h-8 px-3 flex items-center gap-1 text-xs text-[hsl(265,89%,72%)] hover:text-[hsl(265,89%,80%)] border border-dashed border-[hsl(232,16%,28%)] rounded-[0.875rem] transition-colors">
                      <FiPlus className="w-3 h-3" />
                      Add
                    </button>
                  </div>
                  {si < mappings.length - 1 && <Separator className="bg-[hsl(232,16%,28%)] mt-4" />}
                </div>
              ))}
            </CardContent>
          </CollapsibleContent>
        </Collapsible>
      </Card>

      <Button onClick={handleSave} className="bg-[hsl(265,89%,72%)] hover:bg-[hsl(265,89%,65%)] text-white rounded-[0.875rem] shadow-xl font-medium tracking-tight">
        {saved ? (
          <>
            <FiCheckCircle className="mr-2 h-4 w-4" />
            Settings Saved
          </>
        ) : (
          'Save Settings'
        )}
      </Button>
    </div>
  )
}

// ─── Main Page ───────────────────────────────────────────────────────────────

export default function Page() {
  const [activePage, setActivePage] = useState<'dashboard' | 'reports' | 'settings'>('dashboard')
  const [triagedBugs, setTriagedBugs] = useState<TriagedBug[]>([])
  const [severityBreakdown, setSeverityBreakdown] = useState<SeverityBreakdown>({ critical: 0, high: 0, medium: 0, low: 0 })
  const [isTriaging, setIsTriaging] = useState(false)
  const [isGeneratingReport, setIsGeneratingReport] = useState(false)
  const [reportData, setReportData] = useState<ReportData | null>(null)
  const [lastTriageTime, setLastTriageTime] = useState('')
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)
  const [triageError, setTriageError] = useState('')
  const [reportError, setReportError] = useState('')
  const [sampleDataOn, setSampleDataOn] = useState(false)
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS)

  // Load settings from localStorage
  useEffect(() => {
    try {
      const stored = localStorage.getItem('bug-triage-settings')
      if (stored) {
        const parsed = JSON.parse(stored)
        if (parsed && typeof parsed === 'object') {
          setSettings((prev) => ({ ...prev, ...parsed }))
        }
      }
    } catch {
      // ignore localStorage errors
    }
  }, [])

  const saveSettings = useCallback((s: AppSettings) => {
    setSettings(s)
    try {
      localStorage.setItem('bug-triage-settings', JSON.stringify(s))
    } catch {
      // ignore localStorage errors
    }
  }, [])

  // Compute display data based on sample toggle
  const displayBugs = sampleDataOn && triagedBugs.length === 0 ? SAMPLE_BUGS : triagedBugs
  const displayBreakdown = sampleDataOn && triagedBugs.length === 0 ? SAMPLE_BREAKDOWN : severityBreakdown

  // ─── Run Triage ──────────────────────────────────────────────────────────

  const handleRunTriage = useCallback(async () => {
    setIsTriaging(true)
    setTriageError('')
    setActiveAgentId(MANAGER_AGENT_ID)
    try {
      const message = `Run bug triage with the following configuration:\nGmail search query: "${settings.gmailQuery}"\nSlack channel for critical alerts: "${settings.slackChannel}"\nSeverity keyword mappings: ${JSON.stringify(settings.keywordMappings)}\nPlease fetch bug emails, classify them by severity and priority, and send Slack alerts for any Critical bugs.`

      const result: AIAgentResponse = await callAIAgent(message, MANAGER_AGENT_ID)

      if (result.success) {
        const data = parseAgentData(result)
        const bugs = Array.isArray(data?.triaged_bugs) ? data.triaged_bugs : []
        setTriagedBugs(bugs)
        setSeverityBreakdown(data?.severity_breakdown ?? { critical: 0, high: 0, medium: 0, low: 0 })
        setLastTriageTime(new Date().toISOString())
        if (sampleDataOn) setSampleDataOn(false)
      } else {
        setTriageError(result?.error ?? result?.response?.message ?? 'Triage failed. Please try again.')
      }
    } catch (err: any) {
      setTriageError(err?.message ?? 'Triage failed. Please try again.')
    } finally {
      setIsTriaging(false)
      setActiveAgentId(null)
    }
  }, [settings, sampleDataOn])

  // ─── Generate Report ─────────────────────────────────────────────────────

  const handleGenerateReport = useCallback(async () => {
    setIsGeneratingReport(true)
    setReportError('')
    setActiveAgentId(REPORT_AGENT_ID)
    try {
      const bugsToReport = displayBugs
      const breakdownToReport = displayBreakdown

      const message = `Generate a structured triage report for the following classified bugs:\n${JSON.stringify(bugsToReport)}\nTotal bugs: ${bugsToReport.length}\nSeverity breakdown: ${JSON.stringify(breakdownToReport)}`

      const result: AIAgentResponse = await callAIAgent(message, REPORT_AGENT_ID)

      if (result.success) {
        const data = parseAgentData(result)
        setReportData({
          markdown: data?.report_markdown ?? '',
          generatedAt: data?.generated_at ?? new Date().toISOString(),
          totalBugs: data?.total_bugs_analyzed ?? 0,
          severitySummary: data?.severity_summary ?? { critical: 0, high: 0, medium: 0, low: 0 },
        })
      } else {
        setReportError(result?.error ?? result?.response?.message ?? 'Report generation failed. Please try again.')
      }
    } catch (err: any) {
      setReportError(err?.message ?? 'Report generation failed. Please try again.')
    } finally {
      setIsGeneratingReport(false)
      setActiveAgentId(null)
    }
  }, [displayBugs, displayBreakdown])

  // ─── Navigation Items ────────────────────────────────────────────────────

  const navItems = [
    { id: 'dashboard' as const, label: 'Dashboard', icon: FiBug },
    { id: 'reports' as const, label: 'Reports', icon: FiFileText },
    { id: 'settings' as const, label: 'Settings', icon: FiSettings },
  ]

  return (
    <ErrorBoundary>
      <div style={THEME_VARS} className="min-h-screen bg-[hsl(231,18%,14%)] text-[hsl(60,30%,96%)] font-sans tracking-tight leading-relaxed">
        <div className="flex min-h-screen">
          {/* ── Sidebar (desktop) ──────────────────────────────────────── */}
          <aside className="hidden md:flex flex-col w-[240px] bg-[hsl(231,18%,12%)] border-r border-[hsl(232,16%,22%)] p-4 flex-shrink-0">
            <div className="flex items-center gap-2.5 px-2 mb-8">
              <div className="w-9 h-9 rounded-[0.875rem] bg-[hsl(265,89%,72%)] bg-opacity-20 flex items-center justify-center">
                <FiBug className="w-5 h-5 text-[hsl(265,89%,72%)]" />
              </div>
              <div>
                <h1 className="text-sm font-bold text-[hsl(60,30%,96%)] tracking-tight">Bug Triage</h1>
                <p className="text-[10px] text-[hsl(228,10%,62%)]">Assistant</p>
              </div>
            </div>

            <nav className="space-y-1 flex-1">
              {navItems.map((item) => {
                const Icon = item.icon
                const isActive = activePage === item.id
                return (
                  <button
                    key={item.id}
                    onClick={() => setActivePage(item.id)}
                    className={cn(
                      'w-full flex items-center gap-3 px-3 py-2.5 rounded-[0.875rem] text-sm font-medium transition-all duration-200',
                      isActive
                        ? 'bg-[hsl(265,89%,72%)] bg-opacity-15 text-[hsl(265,89%,72%)]'
                        : 'text-[hsl(228,10%,62%)] hover:bg-[hsl(232,16%,24%)] hover:text-[hsl(60,30%,96%)]'
                    )}
                  >
                    <Icon className="w-4 h-4" />
                    {item.label}
                  </button>
                )
              })}
            </nav>

            <div className="mt-auto space-y-4">
              <AgentStatusPanel activeAgentId={activeAgentId} />
            </div>
          </aside>

          {/* ── Mobile bottom nav ──────────────────────────────────────── */}
          <div className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-[hsl(231,18%,12%)] border-t border-[hsl(232,16%,22%)]">
            <div className="flex">
              {navItems.map((item) => {
                const Icon = item.icon
                const isActive = activePage === item.id
                return (
                  <button
                    key={item.id}
                    onClick={() => setActivePage(item.id)}
                    className={cn(
                      'flex-1 flex flex-col items-center gap-1 py-3 text-[10px] font-medium transition-colors',
                      isActive ? 'text-[hsl(265,89%,72%)]' : 'text-[hsl(228,10%,62%)]'
                    )}
                  >
                    <Icon className="w-5 h-5" />
                    {item.label}
                  </button>
                )
              })}
            </div>
          </div>

          {/* ── Main Content ───────────────────────────────────────────── */}
          <main className="flex-1 overflow-y-auto pb-20 md:pb-0">
            {/* Top bar */}
            <div className="sticky top-0 z-40 bg-[hsl(231,18%,14%)] bg-opacity-90 backdrop-blur-lg border-b border-[hsl(232,16%,28%)] px-6 py-3 flex items-center justify-between">
              <div className="flex items-center gap-3 md:hidden">
                <div className="w-7 h-7 rounded-[0.875rem] bg-[hsl(265,89%,72%)] bg-opacity-20 flex items-center justify-center">
                  <FiBug className="w-3.5 h-3.5 text-[hsl(265,89%,72%)]" />
                </div>
                <h1 className="text-sm font-bold text-[hsl(60,30%,96%)]">Bug Triage</h1>
              </div>
              <div className="hidden md:flex items-center gap-2">
                {lastTriageTime ? (
                  <span className="text-xs text-[hsl(228,10%,62%)] flex items-center gap-1.5">
                    <FiClock className="w-3 h-3" />
                    Last run: {formatDate(lastTriageTime)}
                  </span>
                ) : (
                  <span className="text-xs text-[hsl(228,10%,62%)]">No triage runs yet</span>
                )}
              </div>
              <div className="flex items-center gap-3">
                <Label htmlFor="sample-toggle" className="text-xs text-[hsl(228,10%,62%)] cursor-pointer select-none">Sample Data</Label>
                <Switch
                  id="sample-toggle"
                  checked={sampleDataOn}
                  onCheckedChange={setSampleDataOn}
                />
              </div>
            </div>

            <div className="p-6">
              {activePage === 'dashboard' && (
                <DashboardScreen
                  triagedBugs={displayBugs}
                  severityBreakdown={displayBreakdown}
                  isTriaging={isTriaging}
                  lastTriageTime={lastTriageTime}
                  onRunTriage={handleRunTriage}
                  errorMsg={triageError}
                />
              )}
              {activePage === 'reports' && (
                <ReportsScreen
                  reportData={reportData}
                  isGenerating={isGeneratingReport}
                  onGenerate={handleGenerateReport}
                  hasTriagedBugs={displayBugs.length > 0}
                  errorMsg={reportError}
                />
              )}
              {activePage === 'settings' && (
                <SettingsScreen
                  settings={settings}
                  onSave={saveSettings}
                />
              )}
            </div>
          </main>
        </div>
      </div>
    </ErrorBoundary>
  )
}
