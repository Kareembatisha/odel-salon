import { HttpClient, HttpParams } from "@angular/common/http";
import { Injectable, inject } from "@angular/core";
import { Observable } from "rxjs";

import { environment } from "@env/environment";
import { ApiResponse } from "@shared/model/api_response.model";
import {
  SupportInfo,
  SupportMessage,
  SupportMessageIdsRequest,
  SupportMessagesQuery,
} from "../model/support.model";
import { ISupportRepository } from "./support.repository";

@Injectable({ providedIn: "root" })
export class SupportApiRepository implements ISupportRepository {
  private readonly http = inject(HttpClient);
  private readonly infoUrl = `${environment.apiUrl}/settings/support`;
  private readonly messagesUrl = `${environment.apiUrl}/support-messages`;

  getInfo(): Observable<ApiResponse<SupportInfo>> {
    return this.http.get<ApiResponse<SupportInfo>>(this.infoUrl);
  }

  updateInfo(payload: SupportInfo): Observable<ApiResponse<null>> {
    return this.http.put<ApiResponse<null>>(this.infoUrl, payload);
  }

  getMessages(query: SupportMessagesQuery): Observable<ApiResponse<SupportMessage[]>> {
    let params = new HttpParams()
      .set("pageNumber", query.pageNumber)
      .set("pageSize", query.pageSize);
    if (query.status !== undefined) params = params.set("status", query.status);
    if (query.search) params = params.set("search", query.search);
    return this.http.get<ApiResponse<SupportMessage[]>>(this.messagesUrl, { params });
  }

  markHandled(payload: SupportMessageIdsRequest): Observable<ApiResponse<null>> {
    return this.http.patch<ApiResponse<null>>(`${this.messagesUrl}/handled`, payload);
  }

  /** `HttpClient.delete` has no body argument, so the JSON goes through `options.body`. */
  deleteMessages(payload: SupportMessageIdsRequest): Observable<ApiResponse<null>> {
    return this.http.delete<ApiResponse<null>>(this.messagesUrl, { body: payload });
  }
}
