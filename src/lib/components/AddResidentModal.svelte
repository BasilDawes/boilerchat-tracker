<script lang="ts">
  import { untrack } from "svelte"
  import type { Resident } from "$lib/types"
  import { fileToAvatarDataUrl, parseResidentFilename } from "$lib/domain-utils"

  interface Props {
    isOpen: boolean
    onClose: () => void
    onAddResidents: (newResidents: Resident[]) => void
  }

  let { isOpen, onClose, onAddResidents }: Props = $props()

  let dialogEl = $state<HTMLDialogElement | null>(null)
  let photoInputEl = $state<HTMLInputElement | null>(null)

  let firstName = $state("")
  let lastName = $state("")
  let roomNumber = $state("")
  let avatarUrl = $state("")
  let isProcessing = $state(false)
  let errorMessage = $state("")

  $effect(() => {
    if (isOpen) {
      untrack(() => {
        firstName = ""
        lastName = ""
        roomNumber = ""
        avatarUrl = ""
        isProcessing = false
        errorMessage = ""
        if (photoInputEl) {
          photoInputEl.value = ""
        }
      })
      if (dialogEl && !dialogEl.open) {
        dialogEl.showModal()
      }
    } else {
      if (dialogEl && dialogEl.open) {
        dialogEl.close()
      }
    }
  })

  function handleDialogClose() {
    if (isOpen) {
      onClose()
    }
  }

  function closeModal() {
    dialogEl?.close()
    onClose()
  }

  function createResidentId(): string {
    return `res-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  }

  function isImageFile(file: File): boolean {
    return file.type.startsWith("image/") || /\.(jpe?g|png|webp|gif|avif|bmp)$/i.test(file.name)
  }

  async function handleManualPhotoChange(e: Event) {
    const file = (e.target as HTMLInputElement).files?.[0]
    if (!file) return
    errorMessage = ""
    isProcessing = true
    try {
      avatarUrl = await fileToAvatarDataUrl(file)
    } catch {
      errorMessage = "Could not load the selected photo."
    } finally {
      isProcessing = false
    }
  }

  function handleClearPhoto() {
    avatarUrl = ""
    if (photoInputEl) {
      photoInputEl.value = ""
    }
  }

  function handleManualSubmit(e: SubmitEvent) {
    e.preventDefault()
    const trimmedFirst = firstName.trim()
    const trimmedLast = lastName.trim()
    const trimmedRoom = roomNumber.trim()

    if (!trimmedFirst || !trimmedRoom) {
      errorMessage = "Please enter at least a first name and room #."
      return
    }

    const fullName = [trimmedFirst, trimmedLast].filter(Boolean).join(" ")
    const newResident: Resident = {
      id: createResidentId(),
      name: fullName,
      roomNumber: trimmedRoom,
      ...(avatarUrl ? { avatarUrl } : {}),
      domains: [],
      isArchived: false,
    }

    onAddResidents([newResident])
    closeModal()
  }

  async function importFiles(files: FileList | null, emptyError: string) {
    if (!files || files.length === 0) return

    const imageFiles = Array.from(files).filter(isImageFile)
    if (imageFiles.length === 0) {
      errorMessage = emptyError
      return
    }

    errorMessage = ""
    isProcessing = true
    try {
      const imported: Resident[] = []
      for (const file of imageFiles) {
        const { roomNumber: parsedRoom, name: parsedName } = parseResidentFilename(file.name)
        const parsedAvatar = await fileToAvatarDataUrl(file)
        imported.push({
          id: createResidentId(),
          name: parsedName,
          roomNumber: parsedRoom,
          avatarUrl: parsedAvatar,
          domains: [],
          isArchived: false,
        })
      }

      onAddResidents(imported)
      closeModal()
    } catch {
      errorMessage = "Failed to import one or more image files."
    } finally {
      isProcessing = false
    }
  }

  function handleBulkImportFolder() {
    const input = document.createElement("input")
    input.type = "file"
    input.setAttribute("webkitdirectory", "")
    input.setAttribute("directory", "")
    input.multiple = true
    input.accept = "image/*"
    input.onchange = async (e) => {
      await importFiles(
        (e.target as HTMLInputElement).files,
        "No image files found in the selected folder.",
      )
    }
    input.click()
  }

  function handleImportSinglePerson() {
    const input = document.createElement("input")
    input.type = "file"
    input.accept = "image/*"
    input.onchange = async (e) => {
      await importFiles((e.target as HTMLInputElement).files, "Please select a valid image file.")
    }
    input.click()
  }
</script>

<dialog
  bind:this={dialogEl}
  closedby="any"
  aria-labelledby="add-resident-title"
  onclose={handleDialogClose}
  class="m-auto max-h-[90vh] w-[calc(100%-2rem)] max-w-md overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-2xl backdrop:bg-black/40 backdrop:backdrop-blur-xs"
>
  <div class="flex max-h-[90vh] flex-col">
    <!-- Header -->
    <div class="flex items-center justify-between border-b border-neutral-100 px-5 py-3.5">
      <h1 id="add-resident-title" class="text-base font-bold text-neutral-900">Add Person</h1>
      <button
        type="button"
        onclick={closeModal}
        aria-label="Close add person modal"
        class="flex h-8 w-8 items-center justify-center rounded-md text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700"
      >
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

    <!-- Scrollable Body -->
    <div class="flex-1 space-y-5 overflow-y-auto p-5">
      {#if errorMessage}
        <div
          class="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
          role="alert"
        >
          {errorMessage}
        </div>
      {/if}

      <!-- Manual Entry Form -->
      <form onsubmit={handleManualSubmit} class="space-y-4">
        <div class="flex items-start gap-4">
          <!-- Photo Upload Preview -->
          <div class="flex shrink-0 flex-col items-center gap-1.5">
            <button
              type="button"
              onclick={() => photoInputEl?.click()}
              disabled={isProcessing}
              aria-label="Upload resident photo"
              class="group relative flex aspect-3/4 w-20 items-center justify-center overflow-hidden rounded-lg border-2 border-dashed border-neutral-300 bg-neutral-50 text-neutral-400 transition hover:border-neutral-400 hover:bg-neutral-100"
            >
              {#if avatarUrl}
                <img src={avatarUrl} alt="Resident preview" class="h-full w-full object-cover" />
              {:else}
                <div class="flex flex-col items-center gap-1 px-1 text-center">
                  <svg class="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      stroke-width="1.75"
                      d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z"
                    />
                    <path
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      stroke-width="1.75"
                      d="M15 13a3 3 0 11-6 0 3 3 0 016 0z"
                    />
                  </svg>
                  <span class="text-[10px] font-medium">Photo</span>
                </div>
              {/if}
            </button>
            <input
              bind:this={photoInputEl}
              type="file"
              accept="image/*"
              onchange={handleManualPhotoChange}
              class="sr-only"
            />
            {#if avatarUrl}
              <button
                type="button"
                onclick={handleClearPhoto}
                class="text-[11px] font-medium text-neutral-500 hover:text-neutral-800"
              >
                Remove
              </button>
            {/if}
          </div>

          <!-- Name & Room Fields -->
          <div class="flex-1 space-y-3">
            <div>
              <label for="add-first-name" class="mb-1 block text-xs font-semibold text-neutral-700">
                First Name
              </label>
              <input
                id="add-first-name"
                type="text"
                bind:value={firstName}
                required
                autofocus
                placeholder="Jane"
                class="w-full rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-sm text-neutral-900 placeholder-neutral-400 focus:border-neutral-500"
              />
            </div>

            <div>
              <label for="add-last-name" class="mb-1 block text-xs font-semibold text-neutral-700">
                Last Name
              </label>
              <input
                id="add-last-name"
                type="text"
                bind:value={lastName}
                placeholder="Doe"
                class="w-full rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-sm text-neutral-900 placeholder-neutral-400 focus:border-neutral-500"
              />
            </div>

            <div>
              <label
                for="add-room-number"
                class="mb-1 block text-xs font-semibold text-neutral-700"
              >
                Room #
              </label>
              <input
                id="add-room-number"
                type="text"
                bind:value={roomNumber}
                required
                placeholder="201"
                class="w-full rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-sm text-neutral-900 placeholder-neutral-400 focus:border-neutral-500"
              />
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={isProcessing}
          class="w-full rounded-lg bg-neutral-900 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-neutral-800 active:scale-[0.99] disabled:opacity-50"
        >
          Add Person
        </button>
      </form>

      <!-- Divider -->
      <div class="relative flex items-center py-1">
        <div class="flex-grow border-t border-neutral-200"></div>
        <span class="mx-3 shrink text-[11px] font-medium tracking-wide text-neutral-400 uppercase">
          or import from files
        </span>
        <div class="flex-grow border-t border-neutral-200"></div>
      </div>

      <!-- Import Actions -->
      <div class="space-y-3">
        <div class="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onclick={handleBulkImportFolder}
            disabled={isProcessing}
            class="flex items-center justify-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs font-semibold text-neutral-800 shadow-2xs transition hover:bg-neutral-50 active:bg-neutral-100 disabled:opacity-50"
          >
            <svg
              class="h-4 w-4 text-neutral-500"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V7z"
              />
            </svg>
            <span>Bulk Import Folder</span>
          </button>

          <button
            type="button"
            onclick={handleImportSinglePerson}
            disabled={isProcessing}
            class="flex items-center justify-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs font-semibold text-neutral-800 shadow-2xs transition hover:bg-neutral-50 active:bg-neutral-100 disabled:opacity-50"
          >
            <svg
              class="h-4 w-4 text-neutral-500"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
              />
            </svg>
            <span>Import Single Person</span>
          </button>
        </div>

        <!-- Naming Convention Explanation -->
        <div
          class="rounded-lg border border-neutral-200 bg-neutral-50 p-3 text-xs text-neutral-600"
        >
          <p class="font-semibold text-neutral-800">File naming convention for imports</p>
          <p class="mt-1 leading-relaxed">
            Name each photo as
            <code
              class="rounded bg-neutral-200/70 px-1 py-0.5 text-[11px] font-medium text-neutral-900"
            >
              room, first name, last name.jpg
            </code>
            (for example,
            <code class="rounded bg-neutral-200/70 px-1 py-0.5 text-[11px] text-neutral-800">
              201, Jane, Doe.jpg
            </code>).
            <code class="rounded bg-neutral-200/70 px-1 py-0.5 text-[11px] text-neutral-800">
              room, full name.jpg
            </code>
            and
            <code class="rounded bg-neutral-200/70 px-1 py-0.5 text-[11px] text-neutral-800">
              room - name.jpg
            </code>
            are also supported.
          </p>
        </div>
      </div>
    </div>
  </div>
</dialog>
