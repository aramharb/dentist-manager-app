import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { ClinicIconComponent } from '../clinic-icon/clinic-icon.component';
import { WorkspaceElementDirective } from '../../../core/interface/workspace-element.directive';
import { WorkspaceInterfaceService } from '../../../core/interface/workspace-interface.service';

@Component({
  selector: 'app-secretary-nav-item',
  standalone: true,
  imports: [CommonModule, RouterLink, RouterLinkActive, ClinicIconComponent, WorkspaceElementDirective],
  template: `
    <a
      class="nav-item"
      [studioPart]="workspacePart"
      [studioPartLabel]="label"
      [routerLink]="link"
      routerLinkActive="active"
      [routerLinkActiveOptions]="{ exact: true }"
      (click)="navigate.emit(link)"
    >
      <app-clinic-icon class="nav-icon" [studioPart]="workspacePart ? workspacePart + '-icon' : ''"
        [studioPartValue]="workspacePart ? icon : null" [name]="iface.elementText(workspacePart + '-icon', icon)"></app-clinic-icon>
      <span [attr.data-studio-text]="labelKey || null" [studioPart]="workspacePart ? workspacePart + '-label' : ''"
        [studioPartValue]="workspacePart ? label : null" [studioPartInline]="!!workspacePart"
        [attr.data-no-translate]="customLabel || iface.layout().elements?.[workspacePart + '-label']?.text != null ? '' : null">
        {{ iface.elementText(workspacePart + '-label', label) }}
      </span>
      <i class="nav-badge" *ngIf="badge > 0" [studioPart]="workspacePart ? workspacePart + '-badge' : ''"
        [studioPartValue]="badge.toString()" [studioPartInline]="!!workspacePart">{{ iface.elementText(workspacePart + '-badge', badge.toString()) }}</i>
    </a>
  `,
  styleUrl: './nav-item.component.css',
})
export class NavItemComponent {
  @Input() icon = '';
  @Input() label = '';
  @Input() labelKey = '';
  @Input() workspacePart = '';
  @Input() customLabel = false;
  @Input() link = '';
  @Input() badge = 0;
  @Output() navigate = new EventEmitter<string>();
  readonly iface = inject(WorkspaceInterfaceService);
}
