<script lang="ts">
  import { tick, untrack } from "svelte"
  import type { DomainDeadlines, Resident } from "$lib/types"
  import { settingsStore } from "$lib/settings.svelte"
  import {
    countBullets,
    fileToAvatarDataUrl,
    formatLastSeen,
    getEnumeratedDomains,
    getTodayDateString,
  } from "$lib/domain-utils"

  interface Props {
    resident: Resident | null
    isOpen: boolean
    deadlines?: DomainDeadlines
    onClose?: () => void
    onArchive?: (resident: Resident) => void
    onDomainChange?: (domainId: string, value: string) => void
    onSave?: (resident: Resident) => void
  }

  let { resident, isOpen, deadlines, onClose, onArchive, onDomainChange, onSave }: Props = $props()

  let effectiveDeadlines = $derived(deadlines ?? settingsStore.current.domains)
  const today = getTodayDateString()

  // Dynamically compute enumerated domains based on deadlines in settings compared to current day
  let enumeratedDomains = $derived(
    getEnumeratedDomains(effectiveDeadlines, resident?.domains, today),
  )

  let currentDomain = $derived(enumeratedDomains.find((d) => d.status === "current"))

  let displayDomains = $derived(enumeratedDomains.slice().reverse())

  let dialogEl = $state<HTMLDialogElement | null>(null)
  let currentContent = $state("")
  let lastOpenedResidentId = $state<string | null>(null)
  let initialContent = $state<string | null>(null)
  let hasEditedNotes = $state(false)

  let isEditingName = $state(false)
  let editingName = $state("")
  let nameInputEl = $state<HTMLInputElement | null>(null)
  let isEditingRoomNumber = $state(false)
  let editingRoomNumber = $state("")
  let roomNumberInputEl = $state<HTMLInputElement | null>(null)
  let avatarInputEl = $state<HTMLInputElement | null>(null)

  $effect(() => {
    if (isOpen && resident) {
      if (lastOpenedResidentId !== resident.id) {
        lastOpenedResidentId = resident.id
        untrack(() => {
          initialContent = currentDomain?.content ?? ""
          currentContent = initialContent
          hasEditedNotes = false
          isEditingName = false
          isEditingRoomNumber = false
        })
      }
      if (dialogEl && !dialogEl.open) {
        dialogEl.showModal()
      }
    } else {
      lastOpenedResidentId = null
      initialContent = null
      hasEditedNotes = false
      isEditingName = false
      isEditingRoomNumber = false
      if (dialogEl && dialogEl.open) {
        dialogEl.close()
      }
    }
  })

  async function startEditingName() {
    if (!resident) return
    editingName = resident.name
    isEditingName = true
    await tick()
    nameInputEl?.focus()
    nameInputEl?.select()
  }

  function cancelNameEdit() {
    isEditingName = false
    editingName = ""
  }

  function commitNameEdit() {
    if (!isEditingName || !resident) return
    const trimmed = editingName.trim()
    isEditingName = false
    if (!trimmed || trimmed === resident.name) return
    onSave?.({
      ...resident,
      name: trimmed,
    })
  }

  async function startEditingRoomNumber() {
    if (!resident) return
    editingRoomNumber = resident.roomNumber
    isEditingRoomNumber = true
    await tick()
    roomNumberInputEl?.focus()
    roomNumberInputEl?.select()
  }

  function cancelRoomNumberEdit() {
    isEditingRoomNumber = false
    editingRoomNumber = ""
  }

  function commitRoomNumberEdit() {
    if (!isEditingRoomNumber || !resident) return
    const trimmed = editingRoomNumber.trim()
    isEditingRoomNumber = false
    if (!trimmed || trimmed === resident.roomNumber) return
    onSave?.({
      ...resident,
      roomNumber: trimmed,
    })
  }

  function handleInlineEditKeyDown(e: KeyboardEvent, onCommit: () => void, onCancel: () => void) {
    if (e.key === "Enter") {
      e.preventDefault()
      if (e.isComposing || e.keyCode === 229) return
      onCommit()
    } else if (e.key === "Escape") {
      e.preventDefault()
      e.stopPropagation()
      onCancel()
    }
  }

  async function handleAvatarFileChange(e: Event) {
    const input = e.currentTarget as HTMLInputElement
    const file = input.files?.[0]
    input.value = ""
    if (!file || !resident) return

    const isImage =
      file.type.startsWith("image/") || /\.(jpe?g|png|webp|gif|avif|bmp)$/i.test(file.name)
    if (!isImage) return

    const avatarUrl = await fileToAvatarDataUrl(file)
    if (!avatarUrl) return

    onSave?.({
      ...resident,
      avatarUrl,
    })
  }

  function getUpdatedResident(content: string, updatedLastSeen?: string): Resident | null {
    if (!resident || !currentDomain) return resident
    const domains = resident.domains ? [...resident.domains] : []
    const existingIndex = domains.findIndex((d) => d.id === currentDomain.id)
    if (existingIndex >= 0) {
      domains[existingIndex] = {
        ...domains[existingIndex],
        content,
      }
    } else {
      domains.push({
        id: currentDomain.id,
        title: currentDomain.title,
        content,
      })
    }
    return {
      ...resident,
      domains,
      ...(updatedLastSeen !== undefined ? { lastSeen: updatedLastSeen } : {}),
    }
  }

  function handleContentChange(val: string) {
    currentContent = val
    if (initialContent !== null && val !== initialContent) {
      hasEditedNotes = true
    }
    const updatedLastSeen = hasEditedNotes ? new Date().toISOString() : undefined
    if (currentDomain) {
      onDomainChange?.(currentDomain.id, val)
    }
    const updated = getUpdatedResident(val, updatedLastSeen)
    if (updated) {
      onSave?.(updated)
    }
  }

  function handleSaveClick() {
    if (!hasEditedNotes && currentContent === (initialContent ?? "")) {
      return
    }
    const updatedLastSeen =
      hasEditedNotes || currentContent !== (initialContent ?? "")
        ? new Date().toISOString()
        : undefined
    if (currentDomain) {
      onDomainChange?.(currentDomain.id, currentContent)
    }
    const updated = getUpdatedResident(currentContent, updatedLastSeen)
    if (updated) {
      onSave?.(updated)
    }
  }

  function handleKeyDown(e: KeyboardEvent) {
    if (e.key !== "Enter" || e.isComposing) return

    const textarea = e.currentTarget as HTMLTextAreaElement
    const { selectionStart, selectionEnd, value } = textarea

    // Find the start of the current line
    const lastNewline = value.lastIndexOf("\n", selectionStart - 1)
    const lineStart = lastNewline === -1 ? 0 : lastNewline + 1
    const currentLine = value.slice(lineStart, selectionStart)

    // Check if the current line starts with a dash (e.g. "- " or "-")
    const dashMatch = currentLine.match(/^(\s*-\s*)/)
    if (dashMatch) {
      e.preventDefault()

      // Determine indentation and prefix for the next line
      const indentMatch = currentLine.match(/^(\s*)/)
      const indent = indentMatch ? indentMatch[1] : ""
      const prefix = `\n${indent}- `

      // Try execCommand for native undo/redo history, fallback to manual insertion
      let success = false
      try {
        success = document.execCommand("insertText", false, prefix)
      } catch {
        success = false
      }

      if (!success) {
        const nextValue = value.slice(0, selectionStart) + prefix + value.slice(selectionEnd)
        textarea.value = nextValue
        const newCursorPos = selectionStart + prefix.length
        textarea.selectionStart = newCursorPos
        textarea.selectionEnd = newCursorPos
      }

      handleContentChange(textarea.value)
    }
  }

  function autoResize(node: HTMLTextAreaElement, _content?: string) {
    function adjust() {
      if (typeof CSS !== "undefined" && CSS.supports("field-sizing", "content")) {
        return
      }
      requestAnimationFrame(() => {
        node.style.height = "auto"
        node.style.height = `${node.scrollHeight}px`
      })
    }

    adjust()
    node.addEventListener("input", adjust)

    return {
      update() {
        adjust()
      },
      destroy() {
        node.removeEventListener("input", adjust)
      },
    }
  }

  function handleDialogCancel(e: Event) {
    if (isEditingName || isEditingRoomNumber) {
      e.preventDefault()
      if (isEditingName) cancelNameEdit()
      if (isEditingRoomNumber) cancelRoomNumberEdit()
    }
  }

  function handleDialogClose() {
    if (isEditingName) {
      commitNameEdit()
    }
    if (isEditingRoomNumber) {
      commitRoomNumberEdit()
    }
    if (isOpen) {
      handleSaveClick()
      onClose?.()
    }
  }
</script>

<dialog
  bind:this={dialogEl}
  closedby="any"
  aria-labelledby="modal-title"
  oncancel={handleDialogCancel}
  onclose={handleDialogClose}
  class="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-neutral-200 bg-white p-5 shadow-2xl backdrop:bg-black/40 backdrop:backdrop-blur-xs"
>
  {#if resident}
    <!-- Header: Avatar, Name & Last Seen, Archive & Close buttons -->
    <div class="flex items-start justify-between gap-3 border-b border-neutral-100 pb-4">
      <div class="flex min-w-0 flex-1 items-center gap-3">
        <!-- Avatar square (tap to change photo) -->
        <input
          bind:this={avatarInputEl}
          type="file"
          accept="image/*"
          onchange={handleAvatarFileChange}
          class="hidden"
          aria-hidden="true"
          tabindex="-1"
        />
        <button
          type="button"
          onclick={() => avatarInputEl?.click()}
          aria-label={`Change photo for ${resident.name}`}
          title="Tap to change photo"
          class="group relative flex h-14 w-14 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-lg border-2 border-neutral-300 bg-neutral-100 text-neutral-400 transition-colors hover:border-neutral-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-500"
        >
          {#if resident.avatarUrl}
            <img src={resident.avatarUrl} alt={resident.name} class="h-full w-full object-cover" />
          {:else}
            <svg class="h-8 w-8" fill="currentColor" viewBox="0 0 24 24">
              <path
                d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"
              />
            </svg>
          {/if}
          <span
            class="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/35 text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
            aria-hidden="true"
          >
            <svg class="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z"
              />
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M15 13a3 3 0 11-6 0 3 3 0 016 0z"
              />
            </svg>
          </span>
        </button>

        <div class="min-w-0 flex-1">
          {#if isEditingName}
            <h2 id="modal-title" class="sr-only">{resident.name}</h2>
            <label for="resident-name-input" class="sr-only">Resident name</label>
            <input
              bind:this={nameInputEl}
              id="resident-name-input"
              type="text"
              bind:value={editingName}
              onkeydown={(e) => handleInlineEditKeyDown(e, commitNameEdit, cancelNameEdit)}
              onblur={commitNameEdit}
              class="w-full rounded-md border border-neutral-300 px-2 py-0.5 text-lg font-bold text-neutral-900 focus:border-neutral-500 focus:outline-none"
            />
          {:else}
            <h2 id="modal-title" class="text-lg font-bold text-neutral-900">
              <button
                type="button"
                onclick={startEditingName}
                title="Tap to edit name"
                class="-mx-1.5 -my-0.5 max-w-full cursor-pointer truncate rounded-md px-1.5 py-0.5 text-left transition-colors hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-500"
              >
                {resident.name}
              </button>
            </h2>
          {/if}
          <p class="text-xs text-neutral-500">
            last seen {formatLastSeen(resident.lastSeen)}
          </p>
          {#if isEditingRoomNumber}
            <label for="resident-room-input" class="sr-only">Room number</label>
            <input
              bind:this={roomNumberInputEl}
              id="resident-room-input"
              type="text"
              bind:value={editingRoomNumber}
              onkeydown={(e) =>
                handleInlineEditKeyDown(e, commitRoomNumberEdit, cancelRoomNumberEdit)}
              onblur={commitRoomNumberEdit}
              placeholder="Room number"
              class="mt-0.5 w-full rounded-md border border-neutral-300 px-2 py-0.5 text-xs text-neutral-900 focus:border-neutral-500 focus:outline-none"
            />
          {:else}
            <p class="text-xs text-neutral-500">
              <button
                type="button"
                onclick={startEditingRoomNumber}
                title="Tap to edit room number"
                class="-mx-1.5 -my-0.5 max-w-full cursor-pointer truncate rounded-md px-1.5 py-0.5 text-left transition-colors hover:bg-neutral-100 hover:text-neutral-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-500"
              >
                {resident.roomNumber ? `Room ${resident.roomNumber}` : "No room"}
              </button>
            </p>
          {/if}
        </div>
      </div>

      <!-- Action buttons: Archive & Close -->
      <div class="flex shrink-0 items-center gap-1 text-neutral-500">
        <button
          type="button"
          onclick={() => resident && onArchive?.(resident)}
          aria-label={resident.isArchived ? "Unarchive resident" : "Archive resident"}
          title={resident.isArchived ? "Unarchive resident" : "Archive resident"}
          class="flex h-8 w-8 items-center justify-center rounded-md hover:bg-neutral-100 hover:text-neutral-700"
        >
          {#if resident.isArchived}
            <!-- Unarchive icon -->
            <svg class="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-7-2l3-3m0 0l3 3m-3-3v8"
              />
            </svg>
          {:else}
            <!-- Archive icon -->
            <svg class="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4"
              />
            </svg>
          {/if}
        </button>

        <button
          type="button"
          onclick={() => dialogEl?.close()}
          aria-label="Close dialog"
          class="flex h-8 w-8 items-center justify-center rounded-md hover:bg-neutral-100 hover:text-neutral-700"
        >
          <!-- Close X icon -->
          <svg class="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2"
              d="M6 18L18 6M6 6l12 12"
            />
          </svg>
        </button>
      </div>
    </div>

    <!-- Content Sections -->
    <div class="space-y-4 py-4">
      {#each displayDomains as domain (domain.id)}
        {@const isCurrent = domain.status === "current"}
        {@const content = isCurrent ? currentContent : (domain.content ?? "")}
        <div>
          <div class="mb-1 flex items-center justify-between">
            <label
              for={`domain-${domain.id}-input`}
              class="block text-sm font-semibold text-neutral-800"
            >
              {domain.title}
            </label>
            <span class="text-xs text-neutral-400">
              {countBullets(content)}
              {countBullets(content) === 1 ? "bullet" : "bullets"}
            </span>
          </div>
          <textarea
            id={`domain-${domain.id}-input`}
            rows="1"
            disabled={!isCurrent}
            value={content}
            use:autoResize={content}
            oninput={isCurrent
              ? (e) => handleContentChange((e.target as HTMLTextAreaElement).value)
              : undefined}
            onkeydown={isCurrent ? handleKeyDown : undefined}
            onblur={isCurrent ? handleSaveClick : undefined}
            placeholder={isCurrent ? "Free text input (use - for bullets)..." : ""}
            class="[field-sizing:content] w-full resize-none rounded-lg border border-neutral-300 p-2.5 text-sm text-neutral-800 placeholder-neutral-400 focus:border-neutral-500 disabled:border-neutral-200 disabled:bg-neutral-50 disabled:text-neutral-500"
            style="field-sizing: content;"></textarea>
        </div>
      {/each}
    </div>
  {/if}
</dialog>
