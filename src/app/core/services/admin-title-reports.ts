import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { environment } from '../../../environments/environment';

export interface AdminTitleReport {
  id: number;
  type: 'problem' | 'request';
  title_id: number | null;
  requested_title: string | null;
  url: string | null;
  platform: string | null;
  description: string | null;
  status: 'open' | 'resolved' | 'rejected';
  created_at: string;
  title: { id: number; name: string; poster_path: string | null } | null;
  profile: { id: number; name: string } | null;
}

/** Admin review queue for user-submitted problem reports and show requests. */
@Service()
export class AdminTitleReports {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/admin/title-reports`;

  list(filters?: { type?: 'problem' | 'request'; status?: 'open' | 'resolved' | 'rejected' }) {
    return this.http.get<AdminTitleReport[]>(this.base, { params: { ...filters } });
  }

  setStatus(id: number, status: 'open' | 'resolved' | 'rejected') {
    return this.http.patch<AdminTitleReport>(`${this.base}/${id}`, { status });
  }
}
