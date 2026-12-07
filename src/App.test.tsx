import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { handle } from '../server/router';
import { AlertService } from '../server/service';
import { MemoryStore } from '../server/store/memory';
import { resetClientForTests } from './api/client';
import App from './App';
import { DRAWER_EXIT_MS } from './components/drawer/InvestigationDrawer';

let service: AlertService;
let failPatches = false;

/** Answers fetch('/api/...') with the real API, running in memory. */
function stubApi() {
  service = new AlertService(new MemoryStore());
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(new URL(String(input), 'http://localhost'), init);
    if (failPatches && request.method === 'PATCH') {
      return new Response(JSON.stringify({ message: 'Server unavailable.' }), {
        status: 503,
        headers: { 'content-type': 'application/json' },
      });
    }
    return handle(request, service, { sessionId: 'test-session-000001' });
  });
}

beforeEach(() => {
  failPatches = false;
  resetClientForTests();
  stubApi();
});

const row = (id: string) => document.querySelector<HTMLButtonElement>(`[data-alert-row="${id}"]`)!;

async function renderLoaded() {
  const user = userEvent.setup();
  render(<App />);
  await screen.findByRole('heading', { name: 'Active Triage Queue (6)' });
  return user;
}

describe('SentinelSOC console', () => {
  it('loads the queue and KPIs from the API', async () => {
    await renderLoaded();
    expect(screen.getAllByRole('listitem')).toHaveLength(6);
    expect(screen.getByText('14')).toBeInTheDocument();
    expect(screen.getByText('4m 18s')).toBeInTheDocument();
    expect(screen.getByText('-22% vs 7d avg')).toBeInTheDocument();
    expect(screen.getByText('39')).toBeInTheDocument();
    expect(within(row('ALT-9482')).getByText('2m ago')).toBeInTheDocument();
  });

  it('shows a loading state first', () => {
    render(<App />);
    expect(screen.getByText('Loading alerts…')).toHaveAttribute('role', 'status');
  });

  it('opens the drawer with focus inside, and Esc returns focus to the row', async () => {
    const user = await renderLoaded();
    await user.click(row('ALT-9482'));

    const dialog = screen.getByRole('dialog', { name: 'Suspicious Entra ID Token Replay from Anomalous ASN' });
    expect(dialog).toHaveFocus();
    expect(await within(dialog).findByText('Raised by Defender XDR')).toBeInTheDocument();
    // The page behind is inert, so focus can't leave the drawer by tabbing into it.
    expect(row('ALT-9481').closest('[inert]')).not.toBeNull();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(row('ALT-9482')).toHaveFocus();
  });

  it('contains an alert: closes the drawer, confirms, and updates the row and KPIs', async () => {
    const user = await renderLoaded();
    await user.click(row('ALT-9482'));
    await user.click(screen.getByRole('button', { name: 'Revoke Sessions & Isolate Host' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await screen.findByText('Sessions revoked & prod-auth-vm02 isolated')).toBeInTheDocument();
    expect(within(row('ALT-9482')).getByText('Contained')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Active Triage Queue (5)' })).toBeInTheDocument();
    expect(screen.getByText('40')).toBeInTheDocument();
    expect(screen.getByText('13')).toBeInTheDocument();
  });

  it('assigns and unassigns from the drawer, with the timeline updating', async () => {
    const user = await renderLoaded();
    await user.click(row('ALT-9481'));
    const dialog = screen.getByRole('dialog');

    await user.click(within(dialog).getByRole('button', { name: 'Assign to Me' }));
    expect(within(dialog).getByRole('button', { name: 'Assigned to T. Akanbi' })).toBeInTheDocument();
    expect(await within(dialog).findByText('Assigned to T. Akanbi', { selector: 'li span' })).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Assigned to T. Akanbi' }));
    expect(within(dialog).getByRole('button', { name: 'Assign to Me' })).toBeInTheDocument();
    expect(await within(dialog).findByText('Unassigned by T. Akanbi')).toBeInTheDocument();
  });

  it('rolls back and explains when the server rejects a change', async () => {
    const user = await renderLoaded();
    failPatches = true;
    await user.click(row('ALT-9481'));
    await user.click(screen.getByRole('button', { name: 'Assign to Me' }));

    expect(await screen.findByText('Couldn’t assign ALT-9481. Server unavailable.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Assign to Me' })).toBeInTheDocument();
  });

  it('resets the demo', async () => {
    const user = await renderLoaded();
    await user.click(row('ALT-9482'));
    await user.click(screen.getByRole('button', { name: 'Revoke Sessions & Isolate Host' }));
    await screen.findByRole('heading', { name: 'Active Triage Queue (5)' });

    await user.click(screen.getByRole('button', { name: 'Reset demo' }));
    expect(await screen.findByRole('heading', { name: 'Active Triage Queue (6)' })).toBeInTheDocument();
    expect(screen.getByText('Demo reset to the starting queue')).toBeInTheDocument();
  });

  it('announces new alerts that arrive while polling', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      render(<App />);
      await screen.findByRole('heading', { name: 'Active Triage Queue (6)' });
      await act(async () => {
        vi.setSystemTime(Date.now() + 3 * 60_000);
        await vi.advanceTimersByTimeAsync(15_000);
      });
      await waitFor(() => expect(screen.getByText('2 new alerts in the queue.')).toBeInTheDocument());
      expect(screen.getByRole('heading', { name: 'Active Triage Queue (8)' })).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('falls back to the in-browser API when /api is missing', async () => {
    vi.stubGlobal('fetch', async () => new Response('<!doctype html>', { status: 404, headers: { 'content-type': 'text/html' } }));
    await renderLoaded();
    expect(screen.getAllByRole('listitem')).toHaveLength(6);
  });

  it('works without a mouse: rows are buttons in a list', async () => {
    const user = await renderLoaded();
    const list = screen.getByRole('list');
    expect(within(list).getAllByRole('button', { name: /severity/ })).toHaveLength(6);
    row('ALT-9479').focus();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('dialog', { name: 'Outbound Beaconing Detected to Uncategorized C2 IP' })).toBeInTheDocument();
  });

  it('plays an exit animation, hidden and inert, then leaves the page', async () => {
    const user = await renderLoaded();
    await user.click(row('ALT-9482'));
    await user.keyboard('{Escape}');

    // Still on screen for the exit animation, but gone for assistive technology and clicks.
    const exiting = document.querySelector('[role="dialog"]')!;
    expect(exiting).toHaveAttribute('aria-hidden', 'true');
    expect(exiting).toHaveAttribute('inert');
    expect(exiting.className).toContain('animate-drawer-out');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    // The page behind is usable straight away.
    expect(row('ALT-9482')).toHaveFocus();
    expect(row('ALT-9482').closest('[inert]')).toBeNull();

    await waitFor(() => expect(document.querySelector('[role="dialog"]')).toBeNull(), {
      timeout: DRAWER_EXIT_MS + 500,
    });
  });

  it('opens another alert cleanly while the previous one is still closing', async () => {
    const user = await renderLoaded();
    await user.click(row('ALT-9482'));
    await user.keyboard('{Escape}');
    await user.click(row('ALT-9479'));

    const dialog = screen.getByRole('dialog', { name: 'Outbound Beaconing Detected to Uncategorized C2 IP' });
    expect(dialog).toHaveFocus();
    expect(dialog.className).toContain('animate-drawer-in');

    // The earlier exit timer must not close the new drawer.
    await new Promise((resolve) => setTimeout(resolve, DRAWER_EXIT_MS + 100));
    expect(screen.getByRole('dialog', { name: 'Outbound Beaconing Detected to Uncategorized C2 IP' })).toBeInTheDocument();
  });

  it('staggers the drawer sections and respects reduced motion', async () => {
    const user = await renderLoaded();
    await user.click(row('ALT-9482'));
    const sections = [...screen.getByRole('dialog').querySelectorAll<HTMLElement>('.animate-rise-in')];
    expect(sections.map((el) => el.style.animationDelay)).toEqual(['40ms', '75ms', '110ms', '145ms', '180ms', '215ms']);
    expect(sections.every((el) => el.className.includes('motion-reduce:animate-none'))).toBe(true);
  });
});
