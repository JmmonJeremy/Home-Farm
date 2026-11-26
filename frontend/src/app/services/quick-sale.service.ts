import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

export interface CreateQuickSaleRequest {
  datePurchased: string;
  productId: string;
  quantity: number;
  unitPrice: number;
}

export interface CreateQuickSaleResponse {
  message: string;
  quickSale: {
    _id: string;
    orderNumber: string;
    orderTotal: number;
  };
}

export interface QuickSaleHistoryItem {
  date: string;
  productId: string;
  productName: string;
  quantitySold: number;
  moneyReceived: number;
  transactionCount: number;
}

export interface QuickSaleHistoryResponse {
  startDate: string;
  endDate: string;
  sales: QuickSaleHistoryItem[];
  totalReceived: number;
  totalQuantitySold: number;
}

export interface QuickSaleYearlyTotal {
  year: number;
  totalReceived: number;
  transactionCount: number;
}

export interface QuickSaleYearlyTotalsResponse {
  yearlyTotals: QuickSaleYearlyTotal[];
  latestYear: number | null;
}

@Injectable({
  providedIn: 'root'
})
export class QuickSaleService {
  private apiUrl = `${environment.apiUrl}/quick-sales`;

  constructor(private http: HttpClient) {}

  createQuickSale(
    quickSale: CreateQuickSaleRequest
  ): Observable<CreateQuickSaleResponse> {
    return this.http.post<CreateQuickSaleResponse>(
      this.apiUrl,
      quickSale
    );
  }

  // Retrieve Quick Sales grouped by date and product.
  getQuickSaleHistory(
    startDate: string,
    endDate: string
  ): Observable<QuickSaleHistoryResponse> {
    const params = new HttpParams()
      .set('startDate', startDate)
      .set('endDate', endDate);

    return this.http.get<QuickSaleHistoryResponse>(
      `${this.apiUrl}/history`,
      { params }
    );
  }

  // Retrieve full calendar-year Quick Sale totals.
  getQuickSaleYearlyTotals(): Observable<QuickSaleYearlyTotalsResponse> {
    return this.http.get<QuickSaleYearlyTotalsResponse>(
      `${this.apiUrl}/yearly-totals`
    );
  }
}