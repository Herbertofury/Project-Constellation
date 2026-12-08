# Browser containers and split view

The desktop can keep several provider sign-ins open without moving credentials
between them. The existing ChatGPT account stays in **Original ChatGPT**; its
Chromium partition, sign-in, and existing local tool bridge are unchanged.

1. In Chat, select **New account**. Label it, for example “Work”, and choose a
   start page: ChatGPT, Claude, Grok, or Gemini. Sign in within that container
   using the provider's normal sign-in flow. In split view, the form tells you
   which pane will open the new account. A focus change leaves that target
   unchanged; if its tab was replaced, close the form and reopen it from the
   pane you intend to use.
2. Switch using **Left**, or choose a different account in **Right** to open
   both side by side. Changing the active account doesn't sign the other one
   out. **Swap** exchanges panes. **Split pane widths** gives either account
   more room without reloading either pane; the choice is saved for next time.
   **Single view** keeps the focused account full width. Use **Name account**
   to change an account's display name without moving its session. The Left and
   Right lists group tabs by account and show each group's provider.
3. Select a named account and choose **New tab** to open another independent
   page in that account, then select its first tab in the other pane if desired.
   **Name tab** gives the focused page a local label such as “Planning” or
   “Research.” The label stays with that page across restarts and never comes
   from the provider. Clear the name to return to the default. **Close tab**
   closes only the extra page and keeps the account signed in. The pane
   shows the next available tab in that same account, or the previous one
   if needed. If its only remaining tab is already in the other pane, that
   existing view takes the full width.
   On reopen, supported ChatGPT, Claude and Gemini chat page addresses can be
   restored locally. Returning to the provider home clears that tab’s saved
   address. Other unsupported routes do not replace a saved chat. The focused
   pane reports when its current page will not reopen, without displaying or
   storing that address. No drafts, URL queries, login callbacks, or tool
   actions are restored.
4. **Computer access** remains attached to Original ChatGPT. The other
   containers are browser-only: they do not get the owner shell, tools,
   credentials, or permissions from the original.
   If an existing scoped connection is stopped while a file read is in
   progress, that request returns no file contents, including no partial
   results from a batch. This does not retract contents already delivered.

Containers use separate persistent Chromium sessions. Ordinary provider sign-in,
not cookie export/import, is the supported setup. An identity provider that does
not support signing in through an embedded browser may refuse the flow; no
browser identity or provider controls are bypassed. This pass does not claim
one-click migration of Chrome/Edge profiles, all Orca split-tree/tab features,
or authenticated cross-provider acceptance.
