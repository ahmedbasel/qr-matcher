import jsQR from 'jsqr';
import {
  Component,
  ElementRef,
  EventEmitter,
  Input,
  OnDestroy,
  Output,
  ViewChild
} from '@angular/core';

import {
  BrowserQRCodeReader,
  IScannerControls
} from '@zxing/browser';

@Component({
  selector: 'app-qr-scanner',
  standalone: true,
  imports: [],
  templateUrl: './qr-scanner.html',
  styleUrl: './qr-scanner.scss'
})
export class QrScanner implements OnDestroy {

  @ViewChild('qrInput')
  qrInput?: ElementRef<HTMLInputElement>;

  @ViewChild('videoElement')
  videoElement?: ElementRef<HTMLVideoElement>;

  @ViewChild('qrImageInput')
  qrImageInput?: ElementRef<HTMLInputElement>;

  @Input()
  scanType: 'testing' | 'wooden' = 'testing';

  @Output()
  scanned = new EventEmitter<string>();

  @Output()
  closed = new EventEmitter<void>();

  @Output()
  goWooden = new EventEmitter<void>();

  private readonly codeReader = new BrowserQRCodeReader();

  private scannerControls?: IScannerControls;

  private cameraRequestId = 0;

  private startingCamera = false;

  private alreadyScanned = false;

  scanMode: 'camera' | 'hardware' | null = null;

  scannedData = '';
  extractedDrumNumber = '';
  errorMessage = '';
  statusMessage = '';

  isLoading = false;

  // ==============================
  // MODE SELECTION
  // ==============================

  selectMode(mode: 'camera' | 'hardware'): void {
    this.cameraRequestId++;
    this.stopCamera();

    this.startingCamera = false;
    this.clearResult();

    this.scanMode = mode;

    if (mode === 'camera') {
      this.statusMessage = 'جاري تشغيل الكاميرا...';

      setTimeout(() => {
        this.startCamera();
      }, 200);
    } else {
      this.statusMessage = 'Ready to scan';
      setTimeout(() => this.focusInput(), 100);
    }
  }

  changeScanner(): void {
    this.cameraRequestId++;
    this.stopCamera();

    this.startingCamera = false;
    this.clearResult();
    this.scanMode = null;
    this.statusMessage = '';
  }

  // ==============================
  // CAMERA SCANNER
  // ==============================

  async startCamera(): Promise<void> {
    if (
      this.startingCamera ||
      this.alreadyScanned ||
      this.scanMode !== 'camera'
    ) {
      return;
    }

    const video = this.videoElement?.nativeElement;

    if (!video) {
      this.errorMessage = 'Camera element was not found.';
      return;
    }

    const requestId = ++this.cameraRequestId;

    this.startingCamera = true;
    this.isLoading = true;
    this.errorMessage = '';
    this.statusMessage = 'جاري تشغيل الكاميرا...';

    try {
      const controls = await this.codeReader.decodeFromConstraints(
        {
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1920 },
            height: { ideal: 1080 }
          },
          audio: false
        },
        video,
        (result) => {
          if (
            requestId !== this.cameraRequestId ||
            this.alreadyScanned
          ) {
            return;
          }

          if (result) {
            const data = result.getText()?.trim();

            if (data) {
              this.processQrData(data);
            }
          }
        }
      );

      if (
        requestId !== this.cameraRequestId ||
        this.scanMode !== 'camera'
      ) {
        controls.stop();
        return;
      }

      this.scannerControls = controls;
      this.statusMessage = 'Camera is ready. Scan the QR Code.';
    } catch (error) {
      if (requestId === this.cameraRequestId) {
        console.error('Camera error:', error);

        this.errorMessage =
          'Unable to access camera. Please allow camera permission and try again.';

        this.statusMessage = '';
      }
    } finally {
      if (requestId === this.cameraRequestId) {
        this.startingCamera = false;
        this.isLoading = false;
      }
    }
  }

  stopCamera(): void {
    if (this.scannerControls) {
      this.scannerControls.stop();
      this.scannerControls = undefined;
    }

    const video = this.videoElement?.nativeElement;

    if (video?.srcObject) {
      const stream = video.srcObject as MediaStream;

      stream.getTracks().forEach((track) => track.stop());

      video.srcObject = null;
    }
  }

  // ==============================
  // IMAGE UPLOAD
  // ==============================

  openImagePicker(): void {
    if (this.isLoading || this.alreadyScanned) {
      return;
    }

    this.qrImageInput?.nativeElement.click();
  }

  async onImageSelected(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];

  if (!file) return;

  if (!file.type.startsWith('image/')) {
    this.errorMessage = 'Please select a valid image file.';
    input.value = '';
    return;
  }

  this.errorMessage = '';
  this.statusMessage = 'جاري قراءة QR من الصورة...';
  this.isLoading = true;

  try {
    // Load image
    const bitmap = await createImageBitmap(file);

    try {
      // Create canvas
      const canvas = document.createElement('canvas');
      const context = canvas.getContext('2d');

      if (!context) {
        throw new Error('Could not create canvas context.');
      }

      // Resize very large images while preserving quality
      const maxDimension = 3000;
      const scale = Math.min(
        1,
        maxDimension / Math.max(bitmap.width, bitmap.height)
      );

      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);

      context.drawImage(
        bitmap,
        0,
        0,
        canvas.width,
        canvas.height
      );

      const imageData = context.getImageData(
        0,
        0,
        canvas.width,
        canvas.height
      );

      // Decode QR
      const qrCode = jsQR(
        imageData.data,
        imageData.width,
        imageData.height,
        {
          inversionAttempts: 'attemptBoth'
        }
      );

      if (!qrCode?.data) {
        throw new Error('No QR Code detected.');
      }

      // Process QR using existing logic
      this.processQrData(qrCode.data.trim());

    } finally {
      bitmap.close();
    }

  } catch (error) {
    console.error('Image QR scanning error:', error);

    this.errorMessage =
      'Unable to read QR Code. Please try another image or check its quality.';

    this.statusMessage = '';
  } finally {
    this.isLoading = false;
    input.value = '';
  }
}

  // ==============================
  // HARDWARE SCANNER
  // ==============================

  focusInput(): void {
    if (this.scanMode === 'hardware' && !this.alreadyScanned) {
      this.qrInput?.nativeElement.focus();
    }
  }

  onScannerEnter(event: Event): void {
    event.preventDefault();
    this.onScannerNext();
  }

  onScannerNext(): void {
    const input = this.qrInput?.nativeElement;
    const data = input?.value.trim();

    if (!data) {
      this.errorMessage = 'Please scan or enter a QR Code first.';
      return;
    }

    this.processQrData(data);

    if (input) {
      input.value = '';
    }
  }

  // ==============================
  // QR PROCESSING
  // ==============================

  processQrData(data: string): void {
    if (this.alreadyScanned) {
      return;
    }

    const cleanData = data.trim();

    if (!cleanData) {
      this.errorMessage = 'QR Code is empty.';
      return;
    }

    this.errorMessage = '';

    let drumNumber = '';

    if (this.scanType === 'testing') {
      drumNumber = this.extractTestingLabelNumber(cleanData);
    } else {
      drumNumber = this.extractWoodenFactoryNumber(cleanData);
    }

    if (!drumNumber) {
      this.errorMessage =
        this.scanType === 'testing'
          ? 'Invalid Testing Label QR Code. Drum Number was not found.'
          : 'Invalid Wooden Factory QR Code. Drum Number was not found.';

      this.statusMessage = '';
      return;
    }

    this.alreadyScanned = true;

    this.scannedData = cleanData;
    this.extractedDrumNumber = drumNumber;
    this.statusMessage = 'QR Code scanned successfully.';

    this.cameraRequestId++;
    this.stopCamera();

    this.scanned.emit(drumNumber);
  }

  // ==============================
  // DRUM NUMBER EXTRACTION
  // ==============================

  private extractTestingLabelNumber(data: string): string {
    const match = data.match(
      /(?:Drum\s*Number|Dr)\s*:\s*([A-Z]-?\d{5})/i
    );

    return match ? match[1].toUpperCase() : '';
  }

  private extractWoodenFactoryNumber(data: string): string {
    const match = data.match(
      /(?:SER-|DrNumber-\s*:?\s*)([A-Z])-(\d{5})(?:-26)?/i
    );

    return match
      ? `${match[1]}-${match[2]}`.toUpperCase()
      : '';
  }

  // ==============================
  // NAVIGATION
  // ==============================

  goToWooden(): void {
    this.cameraRequestId++;
    this.stopCamera();

    this.startingCamera = false;
    this.clearResult();

    this.scanType = 'wooden';
    this.scanMode = null;

    this.goWooden.emit();
  }

  closeScanner(): void {
    this.cameraRequestId++;
    this.stopCamera();

    this.closed.emit();
  }

  // ==============================
  // HELPERS
  // ==============================

  private clearResult(): void {
    this.scannedData = '';
    this.extractedDrumNumber = '';
    this.errorMessage = '';
    this.statusMessage = '';
    this.isLoading = false;
    this.alreadyScanned = false;
  }

  ngOnDestroy(): void {
    this.cameraRequestId++;
    this.stopCamera();
  }
}
