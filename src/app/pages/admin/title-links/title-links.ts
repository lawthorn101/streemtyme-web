import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { EMPTY, catchError, debounceTime, distinctUntilChanged, map, of, switchMap, tap } from 'rxjs';
import {
  AdminTitleLink,
  AdminTitleLinks,
  AdminTitleSearchResult,
} from '../../../core/services/admin-title-links';

@Component({
  imports: [ReactiveFormsModule],
  selector: 'app-admin-title-links',
  styleUrl: './title-links.scss',
  templateUrl: './title-links.html',
})
export class TitleLinks {
  private readonly titleLinks = inject(AdminTitleLinks);

  readonly items = signal<AdminTitleLink[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly saving = signal(false);

  // Existing-links table search.
  readonly search = new FormControl('', { nonNullable: true });

  // Add/edit form.
  readonly titlePicker = new FormControl('', { nonNullable: true });
  readonly titlePickerResults = signal<AdminTitleSearchResult[]>([]);
  readonly titlePickerLoading = signal(false);
  readonly selectedTitle = signal<AdminTitleSearchResult | null>(null);
  readonly provider = new FormControl('', { nonNullable: true, validators: [Validators.required] });
  readonly url = new FormControl('', { nonNullable: true, validators: [Validators.required] });
  readonly editingId = signal<number | null>(null);
  readonly editingTitleName = signal<string | null>(null);

  constructor() {
    this.load();

    this.search.valueChanges
      .pipe(map((v) => v.trim()), debounceTime(350), distinctUntilChanged(), takeUntilDestroyed())
      .subscribe(() => this.load());

    this.titlePicker.valueChanges
      .pipe(
        map((v) => v.trim()),
        debounceTime(300),
        distinctUntilChanged(),
        tap((v) => {
          if (!v) {
            this.titlePickerResults.set([]);
            this.titlePickerLoading.set(false);
          }
        }),
        switchMap((v) => {
          if (!v || this.editingId() !== null) return EMPTY;
          this.titlePickerLoading.set(true);
          return this.titleLinks.searchTitles(v).pipe(catchError(() => of([])));
        }),
        takeUntilDestroyed(),
      )
      .subscribe((results) => {
        this.titlePickerLoading.set(false);
        this.titlePickerResults.set(results);
      });
  }

  load() {
    this.loading.set(true);
    this.titleLinks.list(this.search.value.trim() || undefined).subscribe({
      next: (items) => {
        this.loading.set(false);
        this.items.set(items);
      },
      error: () => {
        this.loading.set(false);
        this.error.set("Couldn't load title links.");
      },
    });
  }

  displayYear(link: AdminTitleLink | AdminTitleSearchResult): string {
    return link.release_date ? link.release_date.slice(0, 4) : '';
  }

  pickTitle(result: AdminTitleSearchResult) {
    this.selectedTitle.set(result);
    this.titlePicker.setValue(result.name, { emitEvent: false });
    this.titlePickerResults.set([]);
  }

  startEdit(link: AdminTitleLink) {
    this.editingId.set(link.id);
    this.editingTitleName.set(link.name);
    this.selectedTitle.set(null);
    this.provider.setValue(link.provider);
    this.url.setValue(link.url);
  }

  cancelEdit() {
    this.editingId.set(null);
    this.editingTitleName.set(null);
    this.selectedTitle.set(null);
    this.titlePicker.setValue('');
    this.provider.setValue('');
    this.url.setValue('');
  }

  submit() {
    if (this.saving() || this.provider.invalid || this.url.invalid) return;

    const editingId = this.editingId();
    const provider = this.provider.value.trim();
    const url = this.url.value.trim();

    this.saving.set(true);
    this.error.set(null);

    const request = editingId
      ? this.titleLinks.update(editingId, { provider, url })
      : this.createFromPickedTitle(provider, url);

    if (!request) {
      this.saving.set(false);
      this.error.set('Pick a title first.');
      return;
    }

    request.subscribe({
      next: () => {
        this.saving.set(false);
        this.cancelEdit();
        this.load();
      },
      error: () => {
        this.saving.set(false);
        this.error.set("Couldn't save that link - try again.");
      },
    });
  }

  remove(link: AdminTitleLink) {
    if (!confirm(`Delete the ${link.provider} link for "${link.name}"?`)) return;

    this.titleLinks.delete(link.id).subscribe({
      next: () => this.items.update((items) => items.filter((l) => l.id !== link.id)),
      error: () => this.error.set("Couldn't delete that - try again."),
    });
  }

  private createFromPickedTitle(provider: string, url: string) {
    const title = this.selectedTitle();
    if (!title) return null;

    return this.titleLinks.create(title.tmdb_id, title.type, provider, url);
  }
}
