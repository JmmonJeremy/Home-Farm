import { Component, OnDestroy, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { OrderService } from '../../services/order.service';
import { SystemService } from '../../services/system.service';

interface DashboardStat {
  label: string;
  value: number;
  isCurrency?: boolean;
}

@Component({
  selector: 'app-dashboard',
  standalone: false,
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.css',
})
export class Dashboard implements OnInit, OnDestroy {
  showSystemServices = false;
  errorMessage = '';
  isLoading = false;
  isUpdatingSystemStatus = false;

  private systemStatusRetryTimer: ReturnType<typeof setTimeout> | null = null;

  stats = [
    { label: "Month's Quick Sales", value: 0, isCurrency: true },
    { label: "Month's Orders", value: 0 },
    { label: 'Paid', value: 0 },
    { label: 'Unpaid', value: 0 }
  ];

  recentOrders: any[] = [];
  recentQuickOrders: any[] = [];
  goServiceStatus = 'Waking Up...';
  spreadsheetGenerator = 'Waking Up...';

  constructor(
    private orderService: OrderService,  
    private systemService: SystemService,
    private router: Router    
  ) {}

  ngOnInit(): void {
    this.loadDashboardData();
    
    this.refreshSystemStatus({
      wakeGoFirst: true,
      showCheckingDelay: false
    });
  }

  ngOnDestroy(): void {
    this.clearSystemStatusRetry();
  }

  loadDashboardData(): void {
    this.isLoading = true;
    this.errorMessage = '';

    this.orderService.getOrders().subscribe({
      next: (orders) => {
        const regularOrders = orders.filter(
          (order: any) => order.orderSource !== 'Quick Sale'
        );

        const quickSales = orders.filter(
          (order: any) => order.orderSource === 'Quick Sale'
        );

        this.setOrderStats(regularOrders, quickSales);
        this.setRecentOrders(regularOrders);
        this.setRecentQuickOrders(quickSales);

        this.isLoading = false;
      },
      error: () => {
        this.errorMessage = 'Failed to load dashboard orders.';
        this.isLoading = false;
      }
    });
  }

  loadSystemStatus(): void {
    this.refreshSystemStatus({
      wakeGoFirst: true,
      showCheckingDelay: false
    });
  }

  // One shared method for initial load, refresh, and manual update.
  private async refreshSystemStatus(options: {
    wakeGoFirst: boolean;
    showCheckingDelay: boolean;
  }): Promise<void> {
    this.clearSystemStatusRetry();

    if (options.showCheckingDelay) {
      this.isUpdatingSystemStatus = true;
      this.goServiceStatus = 'Checking...';
    }

    if (options.wakeGoFirst) {
      try {
        await firstValueFrom(this.systemService.wakeGoService());
      } catch {
        // Ignore this error. The Node backend status check below decides what to show.
      }
    }

    if (options.showCheckingDelay) {
      await this.delay(2000);
      this.isUpdatingSystemStatus = false;

      if (this.goServiceStatus === 'Checking...') {
        this.goServiceStatus = 'Waking Up...';
      }
    }

    this.systemService.getSystemStatus().subscribe({
      next: (status) => {
        this.goServiceStatus = status.goService;
        this.spreadsheetGenerator = status.spreadsheetGenerator;

        if (status.goService === 'Waking Up...') {
          this.scheduleSystemStatusRetry();
        } else {
          this.clearSystemStatusRetry();
        }
      },
      error: () => {
        this.goServiceStatus = 'Unavailable';
        this.spreadsheetGenerator = 'Express';
        this.clearSystemStatusRetry();
      }
    });
  }

  private scheduleSystemStatusRetry(): void {
    this.clearSystemStatusRetry();

    this.systemStatusRetryTimer = setTimeout(() => {
      this.refreshSystemStatus({
        wakeGoFirst: true,
        showCheckingDelay: false
      });
    }, 5000);
  }

  private clearSystemStatusRetry(): void {
    if (this.systemStatusRetryTimer) {
      clearTimeout(this.systemStatusRetryTimer);
      this.systemStatusRetryTimer = null;
    }
  } 

  setOrderStats(regularOrders: any[], quickSales: any[]): void {
    const today = new Date();

    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, '0');

    const currentMonth = `${year}-${month}`;

    // Include only orders purchased during the current month.
    const monthlyOrders = regularOrders.filter(
      (order) => order.orderDate?.slice(0, 7) === currentMonth
    );

    // Include only Quick Sales purchased during the current month.
    const monthlyQuickSales = quickSales.filter(
      (sale) => sale.orderDate?.slice(0, 7) === currentMonth
    );

    const quickSalesTotal = monthlyQuickSales.reduce(
      (total, sale) => total + Number(sale.orderTotal || 0),
      0
    );

    const paidCount = monthlyOrders.filter(
      (order) => order.paymentStatus === 'Paid'
    ).length;

    const unpaidCount = monthlyOrders.filter(
      (order) => order.paymentStatus === 'Unpaid'
    ).length;

    this.stats[0].value = Math.round(quickSalesTotal * 100) / 100;
    this.stats[1].value = monthlyOrders.length;
    this.stats[2].value = paidCount;
    this.stats[3].value = unpaidCount;
  }

  setRecentOrders(orders: any[]): void {
    this.recentOrders = orders
      .sort(
        (a, b) =>
          new Date(b.orderDate).getTime() -
          new Date(a.orderDate).getTime()
      )
      .slice(0, 3)
      .map(order => ({
        customer: order.customerId?.name || 'Unknown Customer',
        total: order.orderTotal,
        status: order.paymentStatus
      }));
  }

  setRecentQuickOrders(quickSales: any[]): void {
    this.recentQuickOrders = [...quickSales]
      .sort(
        (a, b) =>
          new Date(b.createdAt || b.orderDate).getTime() -
          new Date(a.createdAt || a.orderDate).getTime()
      )
      .slice(0, 3)
      .map(sale => ({
        id: sale._id,
        date: sale.orderDate,
        itemSold: sale.items?.[0]?.productName || 'Unknown Product',
        quantity: sale.items?.[0]?.quantity || 0,
        moneyReceived: sale.orderTotal
      }));
  }

  goToAddOrder(): void {
    this.router.navigate(['/orders/new']);
  }

  goToQuickSale(): void {
    this.router.navigate(['/quick-sale']);
  }

  goToReports(): void {
    this.router.navigate(['/reports'], {
      queryParams: {
        reportType: 'Orders & Payments + Quick Sales',
        source: 'dashboard'
      }
    });
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  get isCheckingGoService(): boolean {
    return this.goServiceStatus === 'Checking...';
  }

  // Uses the same shared refresh method as Dashboard load/retry.
  updateSystemStatus(event: MouseEvent): void {
    event.preventDefault();

    this.refreshSystemStatus({
      wakeGoFirst: true,
      showCheckingDelay: true
    });
  }

  toggleSystemServices(): void {
    this.showSystemServices = !this.showSystemServices;
  }
}