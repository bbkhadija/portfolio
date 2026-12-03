import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Messages } from "@/routes/admin.messages";

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  data: [] as Array<{
    id: string;
    name: string;
    email: string;
    subject: string;
    message: string;
    is_read: boolean;
    created_at: string;
  }>,
  queryError: null as { message: string } | null,
}));

vi.mock("@/lib/supabase", () => ({
  requireSupabase: () => ({ from: mocks.from }),
}));

const select = vi.fn();
const order = vi.fn();
const update = vi.fn();
const deleteMessage = vi.fn();
const eq = vi.fn();
const query = { select, order, update, delete: deleteMessage, eq };

function renderMessages() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <Messages />
    </QueryClientProvider>,
  );
}

describe("Admin Messages", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.data = [];
    mocks.queryError = null;
    mocks.from.mockReturnValue(query);
    select.mockReturnValue(query);
    update.mockReturnValue(query);
    deleteMessage.mockReturnValue(query);
    order.mockImplementation(async () => ({
      data: [...mocks.data],
      error: mocks.queryError,
    }));
    eq.mockImplementation(async (_column: string, id: string) => {
      const payload = update.mock.calls[update.mock.calls.length - 1]?.[0] as
        { is_read: boolean } | undefined;
      const row = mocks.data.find((message) => message.id === id);
      if (payload && row) row.is_read = payload.is_read;
      return { error: null };
    });
  });

  afterEach(cleanup);

  it("affiche les messages complets dans l'ordre récent et permet de changer leur statut", async () => {
    mocks.data.push({
      id: "message-1",
      name: "Awa Diop",
      email: "awa@example.com",
      subject: "Proposition",
      message: "Bonjour, je souhaite échanger au sujet du portfolio.",
      is_read: false,
      created_at: "2025-01-15T10:00:00.000Z",
    });

    renderMessages();

    expect(await screen.findByText("Proposition")).toBeInTheDocument();
    expect(order).toHaveBeenCalledWith("created_at", { ascending: false });
    fireEvent.click(screen.getByRole("button", { name: /Proposition/ }));
    expect(
      await screen.findByText("Bonjour, je souhaite échanger au sujet du portfolio."),
    ).toBeInTheDocument();
    await waitFor(() => expect(update).toHaveBeenCalledWith({ is_read: true }));

    fireEvent.click(await screen.findByRole("button", { name: /Marquer non lu/ }));
    await waitFor(() => expect(update).toHaveBeenLastCalledWith({ is_read: false }));
  });

  it("affiche une erreur de chargement au lieu de présenter la liste comme vide", async () => {
    mocks.queryError = { message: "permission denied" };

    renderMessages();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Impossible de charger les messages : permission denied",
    );
    expect(screen.queryByText("Aucun message reçu pour le moment.")).not.toBeInTheDocument();
  });
});
