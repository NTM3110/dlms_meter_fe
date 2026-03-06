import { Component, OnInit, AfterViewChecked, ChangeDetectorRef, ElementRef, ViewChild } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { MatSelectModule } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatNativeDateModule } from '@angular/material/core';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBarModule, MatSnackBar } from '@angular/material/snack-bar';
import { MatDividerModule } from '@angular/material/divider';
import { MatTableModule } from '@angular/material/table';
import { DlmsService } from '../../../services/dlms.service';
import { MatInputModule } from '@angular/material/input';
import { MatIconModule } from '@angular/material/icon';
import { MatTabsModule } from '@angular/material/tabs';
import { MatTooltipModule } from '@angular/material/tooltip';

// The 4 target energy registers — matched by profile row variable name keywords
const TARGET_OBIS = [
  { obis: '1.1.1.8.0.255', label: 'Active Energy Import +A (QI+QIV)', shortLabel: 'Act. Import +A', icon: 'bolt', color: '#012596', profileKey: 'kwhnhan', unit: 'Wh' },
  { obis: '1.1.2.8.0.255', label: 'Active Energy Export −A (QII+QIII)', shortLabel: 'Act. Export −A', icon: 'electric_bolt', color: '#dc3545', profileKey: 'kwhgiao', unit: 'Wh' },
  { obis: '1.1.3.8.0.255', label: 'Reactive Energy Import +R (QI+QII)', shortLabel: 'React. Import +R', icon: 'flash_on', color: '#28a745', profileKey: 'kvarhnhan', unit: 'varh' },
  { obis: '1.1.4.8.0.255', label: 'Reactive Energy Export −R (QIII+QIV)', shortLabel: 'React. Export −R', icon: 'flash_off', color: '#FF6D00', profileKey: 'kvarhgiao', unit: 'varh' },
];

// Chart color palette presets
export const CHART_PALETTES: { name: string; color: string }[] = [
  { name: 'Blue', color: '#012596' },
  { name: 'Green', color: '#28a745' },
  { name: 'Orange', color: '#FF6D00' },
  { name: 'Teal', color: '#17a2b8' },
  { name: 'Purple', color: '#6f42c1' },
  { name: 'Red', color: '#dc3545' },
];

@Component({
  selector: 'app-instantaneous',
  imports: [
    CommonModule,
    FormsModule,
    MatCardModule,
    MatSelectModule,
    MatButtonModule,
    MatDatepickerModule,
    MatNativeDateModule,
    MatProgressSpinnerModule,
    MatSnackBarModule,
    MatInputModule,
    MatIconModule,
    MatDividerModule,
    MatTableModule,
    MatTabsModule,
    MatTooltipModule,
  ],
  templateUrl: './instantaneous.html',
  styleUrl: './instantaneous.scss',
  providers: [DatePipe]
})
export class Instantaneous implements OnInit, AfterViewChecked {
  @ViewChild('chartCanvas') chartCanvas!: ElementRef<HTMLCanvasElement>;

  meters: any[] = [];
  selectedMeasurementPoint: string | null = null;
  selectedDate: Date | null = new Date();

  loading = false;
  exporting = false;
  readingResult: any = null;

  displayedColumns: string[] = [];
  dataSource: any[] = [];
  isTableData = false;
  tableMode: 'billing' | 'profile' | 'none' = 'none';

  // Chart
  chartData: { label: string; value: number; unit: string }[] = [];
  chartPalettes = CHART_PALETTES;
  selectedChartColor = CHART_PALETTES[0].color;
  private chartNeedsRedraw = false;

  // Stat cards
  statCards: { obis: string; label: string; shortLabel: string; value: string; unit: string; delta?: string; icon: string; color: string }[] = [];

  constructor(
    private dlmsService: DlmsService,
    private snackBar: MatSnackBar,
    private datePipe: DatePipe,
    private cdr: ChangeDetectorRef
  ) { }

  ngOnInit() {
    this.dlmsService.getMeters().subscribe({
      next: (res) => this.meters = res,
      error: (err) => console.log('Error loading meters', err)
    });
  }

  ngAfterViewChecked() {
    if (this.chartNeedsRedraw && this.chartCanvas) {
      this.chartNeedsRedraw = false;
      // Defer draw so the tab body has fully rendered and has correct clientWidth
      setTimeout(() => this.drawChart(), 50);
    }
  }

  /** Called by mat-tab-group (selectedTabChange) — redraws chart when Chart tab is re-activated */
  onTabChange(event: any) {
    // Tab index 0 is Chart View
    if (event.index === 0 && this.chartData.length > 0) {
      // Use setTimeout so the tab animation completes and clientWidth is correct
      setTimeout(() => this.drawChart(), 150);
    }
  }

  onColorChange(color: string) {
    this.selectedChartColor = color;
    if (this.chartData.length > 0) {
      this.drawChart();
    }
  }

  readBilling() {
    if (!this.selectedMeasurementPoint) {
      this.snackBar.open('Please select a meter first', 'Close', { duration: 3000 });
      return;
    }

    this.loading = true;
    this.readingResult = null;
    this.isTableData = false;
    this.tableMode = 'none';
    this.dataSource = [];
    this.displayedColumns = [];
    this.chartData = [];
    this.statCards = [];

    this.dlmsService.getInstantaneousData(this.selectedMeasurementPoint).subscribe({
      next: (res) => {
        this.readingResult = res;
        this.loading = false;

        if (res && res.data && Array.isArray(res.data) && res.data.length > 0) {
          this.isTableData = true;
          this.tableMode = 'billing';
          this.displayedColumns = ['obis', 'description', 'value', 'unit'];
          this.dataSource = res.data;

          // Build stat cards from the 4 target OBIS codes
          this.statCards = TARGET_OBIS.map(target => {
            const row = res.data.find((r: any) => r.obis === target.obis);
            return {
              ...target,
              value: row ? (row.value ?? '—') : '—',
              unit: row ? (row.unit ?? '') : '',
            };
          });
        }

        this.cdr.detectChanges();
        this.snackBar.open('Read billing success', 'Close', { duration: 3000 });
      },
      error: (err) => {
        this.loading = false;
        this.cdr.detectChanges();
        this.snackBar.open('Error reading meter', 'Close', { duration: 3000 });
        console.error(err);
      }
    });
  }

  readProfile() {
    if (!this.selectedMeasurementPoint || !this.selectedDate) {
      this.snackBar.open('Please select a meter and a date', 'Close', { duration: 3000 });
      return;
    }

    const formattedDate = this.datePipe.transform(this.selectedDate, 'yyyy-MM-dd') || '';

    this.loading = true;
    this.readingResult = null;
    this.isTableData = false;
    this.tableMode = 'none';
    this.dataSource = [];
    this.displayedColumns = [];
    this.chartData = [];
    this.statCards = [];

    this.dlmsService.getProfileData(this.selectedMeasurementPoint, formattedDate).subscribe({
      next: (res) => {
        this.readingResult = res;
        this.loading = false;

        if (res && res.data && Array.isArray(res.data.data) && res.data.data.length > 0) {
          this.isTableData = true;
          this.tableMode = 'profile';
          const rows: any[][] = res.data.data;

          this.displayedColumns = rows[0].map((_: any, i: number) => `col_${i}`);
          this.dataSource = rows.map((rowArr: any[]) => {
            const obj: any = {};
            rowArr.forEach((val, i) => { obj[`col_${i}`] = val; });
            return obj;
          });

          // Build time-series chart data from the first numerical variable row
          // Profile rows: col0=date, col1=variable name, col2..=interval values
          const firstNumericRow = rows.find((r: any[]) =>
            r.slice(2).some((v: any) => v !== null && !isNaN(Number(v)) && Number(v) !== 0)
          );
          if (firstNumericRow) {
            this.chartData = firstNumericRow.slice(2)
              .map((val: any, i: number) => ({
                label: this.getTimeLabel(i + 2),
                value: val !== null ? (parseFloat(val) || 0) : 0,
                unit: ''
              }));
            this.chartNeedsRedraw = true;
          }

          // Stat cards: match profile rows by the variable name keyword (kwhgiao/kwhnhan/kvarhgiao/kvarnhan)
          // Col 0 = date, Col 1 = variable name, Col 2+ = interval values
          this.statCards = TARGET_OBIS.map(target => {
            const key = target.profileKey.toLowerCase();
            const varRow = rows.find((r: any[]) => {
              const varName: string = (r[1] || '').toString().toLowerCase().replace(/[\s_\-]/g, '');
              return varName.includes(key);
            });
            let value = '—';
            let delta = '';
            if (varRow) {
              const numerics = varRow.slice(2)
                .map((v: any) => (v !== null && v !== '' && !isNaN(Number(v)) ? parseFloat(v) : null))
                .filter((v): v is number => v !== null);
              if (numerics.length >= 2) {
                const diff = numerics[numerics.length - 1] - numerics[0];
                value = diff.toFixed(3);
                delta = `${numerics[0].toFixed(2)} → ${numerics[numerics.length - 1].toFixed(2)}`;
              } else if (numerics.length === 1) {
                value = numerics[0].toFixed(3);
              }
            }
            return {
              ...target,
              value,
              // Use the unit defined in TARGET_OBIS (Wh / varh) — matches what the meter sends
              unit: target.unit,
              delta
            };
          });
        }

        this.snackBar.open('Read profile success', 'Close', { duration: 3000 });
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.loading = false;
        this.cdr.detectChanges();
        this.snackBar.open('Error reading profile', 'Close', { duration: 3000 });
        console.error(err);
      }
    });
  }

  exportCsv() {
    if (!this.selectedMeasurementPoint || !this.selectedDate) {
      this.snackBar.open('Please select a meter and a date', 'Close', { duration: 3000 });
      return;
    }

    const formattedDate = this.datePipe.transform(this.selectedDate, 'yyyy-MM-dd') || '';

    this.exporting = true;
    this.dlmsService.exportProfileCsv(this.selectedMeasurementPoint, formattedDate).subscribe({
      next: (blob) => {
        this.exporting = false;
        this.cdr.detectChanges();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Profile_${this.selectedMeasurementPoint}_${formattedDate}.csv`;
        a.click();
        window.URL.revokeObjectURL(url);
        this.snackBar.open('CSV Exported!', 'Close', { duration: 3000 });
      },
      error: (err) => {
        this.exporting = false;
        this.cdr.detectChanges();
        this.snackBar.open('Error exporting CSV', 'Close', { duration: 3000 });
        console.error(err);
      }
    });
  }

  getTimeLabel(index: number): string {
    if (index <= 1) return '';
    const totalMinutes = (index - 2) * 30;
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    return `${hours}:${minutes === 0 ? '00' : minutes}`;
  }

  drawChart() {
    const canvas = this.chartCanvas?.nativeElement;
    if (!canvas || this.chartData.length === 0) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const container = canvas.parentElement!;
    canvas.width = container.clientWidth - 2;
    canvas.height = 320;

    const W = canvas.width;
    const H = canvas.height;
    const PAD_L = 72, PAD_R = 24, PAD_T = 36, PAD_B = 70;
    const chartW = W - PAD_L - PAD_R;
    const chartH = H - PAD_T - PAD_B;

    ctx.clearRect(0, 0, W, H);

    // Background
    ctx.fillStyle = '#f8f9fd';
    ctx.fillRect(0, 0, W, H);

    const data = this.chartData;
    const maxVal = Math.max(...data.map(d => d.value), 0.001);
    const minVal = Math.min(...data.map(d => d.value), 0);
    const range = maxVal - minVal || 1;

    const barCount = data.length;
    const gap = barCount > 30 ? 2 : barCount > 15 ? 4 : 8;
    const barW = Math.max(4, (chartW - gap * (barCount + 1)) / barCount);

    // Grid lines (5 horizontal)
    const gridCount = 5;
    ctx.setLineDash([5, 5]);
    ctx.lineWidth = 1;
    for (let i = 0; i <= gridCount; i++) {
      const y = PAD_T + chartH - (i / gridCount) * chartH;
      ctx.strokeStyle = '#dde3ef';
      ctx.beginPath();
      ctx.moveTo(PAD_L, y);
      ctx.lineTo(PAD_L + chartW, y);
      ctx.stroke();

      const labelVal = minVal + (i / gridCount) * range;
      ctx.fillStyle = '#6c757d';
      ctx.font = '11px Inter, system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(
        Math.abs(labelVal) >= 1000 ? (labelVal / 1000).toFixed(1) + 'k' :
          labelVal % 1 === 0 ? labelVal.toFixed(0) : labelVal.toFixed(2),
        PAD_L - 6, y + 4
      );
    }
    ctx.setLineDash([]);

    // Axes
    ctx.strokeStyle = '#ced4da';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(PAD_L, PAD_T);
    ctx.lineTo(PAD_L, PAD_T + chartH);
    ctx.lineTo(PAD_L + chartW, PAD_T + chartH);
    ctx.stroke();

    // Zero line if minVal < 0
    if (minVal < 0) {
      const zeroY = PAD_T + chartH - ((0 - minVal) / range) * chartH;
      ctx.strokeStyle = '#868e96';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 3]);
      ctx.beginPath();
      ctx.moveTo(PAD_L, zeroY);
      ctx.lineTo(PAD_L + chartW, zeroY);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Bars
    const baseColor = this.selectedChartColor;
    const zeroY = PAD_T + chartH - ((0 - minVal) / range) * chartH;

    data.forEach((d, i) => {
      const x = PAD_L + gap + i * (barW + gap);
      const valY = PAD_T + chartH - ((d.value - minVal) / range) * chartH;
      const barTop = Math.min(valY, zeroY);
      const barH = Math.abs(zeroY - valY);

      if (barH < 1) return;

      const grad = ctx.createLinearGradient(x, barTop, x, barTop + barH);
      grad.addColorStop(0, baseColor);
      grad.addColorStop(1, baseColor + '60');
      ctx.fillStyle = grad;

      const radius = Math.min(4, barW / 2.5, barH / 2);
      if (d.value >= 0) {
        ctx.beginPath();
        ctx.moveTo(x, zeroY);
        ctx.lineTo(x, barTop + radius);
        ctx.quadraticCurveTo(x, barTop, x + radius, barTop);
        ctx.lineTo(x + barW - radius, barTop);
        ctx.quadraticCurveTo(x + barW, barTop, x + barW, barTop + radius);
        ctx.lineTo(x + barW, zeroY);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillRect(x, barTop, barW, barH);
      }

      // Value label on tall bars
      if (barCount <= 20 && barH > 18) {
        ctx.fillStyle = '#212529';
        ctx.font = 'bold 9px Inter, system-ui, sans-serif';
        ctx.textAlign = 'center';
        const v = Math.abs(d.value) >= 1000 ? (d.value / 1000).toFixed(1) + 'k' :
          d.value % 1 === 0 ? d.value.toFixed(0) : d.value.toFixed(1);
        ctx.fillText(v, x + barW / 2, barTop - 4);
      }

      // X-axis label
      if (barCount <= 48) {
        ctx.save();
        ctx.translate(x + barW / 2, PAD_T + chartH + 8);
        ctx.rotate(-Math.PI / 4);
        ctx.fillStyle = '#495057';
        ctx.font = '10px Inter, system-ui, sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText(d.label, 0, 0);
        ctx.restore();
      }
    });

    // Chart title
    ctx.fillStyle = '#495057';
    ctx.font = 'bold 12px Inter, system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Interval Data', PAD_L + 4, PAD_T - 14);
  }
}
