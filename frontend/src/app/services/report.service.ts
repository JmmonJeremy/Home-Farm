import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

export interface GoogleAuthorizationResponse {
  authorizationUrl: string;
}

export interface GoogleConnectionStatus {
  connected: boolean;
  connectedAt: string | null;
  scope: string | null;
}

export interface GoogleSpreadsheetResponse {
  message: string;
  spreadsheetId: string;
  spreadsheetUrl: string;
  spreadsheetTitle: string;
  orderCount: number;
  generatedAt: string;
  reportType: string;
  quickSaleCount: number;
  quickSaleLineItemCount: number;
}

export interface ReportDefaultDates {
  reportType: string;
  startDate: string;
  endDate: string;
  hasEntries: boolean;
}

@Injectable({
  providedIn: 'root'
})
export class ReportService {
  private apiUrl = `${environment.apiUrl}/reports`;
  private googleSheetsApiUrl = `${environment.apiUrl}/google-sheets`;

  constructor(private http: HttpClient) {}

  // Retrieve default report dates based on the selected report type.
  getReportDefaultDates(reportType: string): Observable<ReportDefaultDates> {
    const params = new HttpParams().set('reportType', reportType);

    return this.http.get<ReportDefaultDates>(
      `${this.apiUrl}/default-dates`,
      { params }
    );
  }
  // Generate existing CSV export.
  generateOrdersPaymentsCsv(startDate: string, endDate: string, reportType: string): Observable<Blob> {
    let params = new HttpParams();
    params = params.set('reportType', reportType);

    if (startDate) {
      params = params.set('startDate', startDate);
    }

    if (endDate) {
      params = params.set('endDate', endDate);
    }

    return this.http.get(`${this.apiUrl}/orders-payments.csv`, {
      params,
      responseType: 'blob'
    });
  }

  // Start Google account authorization.
  connectGoogleAccount(): Observable<GoogleAuthorizationResponse> {
    return this.http.post<GoogleAuthorizationResponse>(
      `${this.googleSheetsApiUrl}/connect`,
      {},
      {
        withCredentials: true
      }
    );
  }

  // Retrieve the logged-in user's Google connection status.
  getGoogleConnectionStatus(): Observable<GoogleConnectionStatus> {
    return this.http.get<GoogleConnectionStatus>(
      `${this.googleSheetsApiUrl}/status`,
      {
        withCredentials: true
      }
    );
  }

  // Create a new Google Sheets spreadsheet.
createGoogleSpreadsheet(startDate: string, endDate: string, reportType: string): Observable<GoogleSpreadsheetResponse> {
  return this.http.post<GoogleSpreadsheetResponse>(
    `${this.googleSheetsApiUrl}/export`,
    {
      reportType,
      startDate: startDate || null,
      endDate: endDate || null
    },
    {
      withCredentials: true
    }
  );
}
}
