import { Service, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';

export interface Profile {
  id: number;
  name: string;
  avatar_color: string | null;
}

interface MintTokenResponse {
  token: string;
  profile: Profile;
}

@Service()
export class Profiles {
  private readonly http = inject(HttpClient);

  list() {
    return this.http.get<Profile[]>(`${environment.apiBaseUrl}/profiles`);
  }

  create(name: string) {
    return this.http.post<Profile>(`${environment.apiBaseUrl}/profiles`, { name });
  }

  mintToken(profileId: number) {
    return this.http.post<MintTokenResponse>(`${environment.apiBaseUrl}/profiles/${profileId}/token`, {});
  }
}
