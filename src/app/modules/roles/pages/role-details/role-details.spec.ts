import { TestBed } from "@angular/core/testing";
import { ActivatedRoute, Router, convertToParamMap } from "@angular/router";
import { TranslateModule } from "@ngx-translate/core";
import { of } from "rxjs";
import { describe, expect, it } from "vitest";

import { BreadcrumbService } from "../../../../layout/main-layout/components/header/breadcrumb.service";
import { AuthService } from "@modules/auth/service/auth.service";

import { RolesService } from "../../service/roles.service";
import { RoleDetails } from "./role-details";

describe("RoleDetails — renaming with unsaved permissions", () => {
  it("keeps the ticks unsaved", () => {
    const modules = [
      { module: "Booking", permissions: [{ name: "View", value: "Booking.View", isEnabled: false }] },
    ];
    TestBed.configureTestingModule({
      imports: [TranslateModule.forRoot()],
      providers: [
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: "2" }) } } },
        { provide: Router, useValue: { navigate: () => undefined } },
        {
          provide: RolesService,
          useValue: {
            saving: () => false,
            getRole: () => of({ id: 2, name: "Cashier", countUsers: 1, modules }),
            rename: () => of(true),
          },
        },
        { provide: AuthService, useValue: { hasPermission: () => true, hasRole: () => false } },
        { provide: BreadcrumbService, useValue: { setBreadcrumbs: () => undefined } },
      ],
    });
    const page = TestBed.runInInjectionContext(() => new RoleDetails()) as unknown as {
      ngOnInit(): void;
      togglePermission(value: string, checked: boolean): void;
      rename(name: string): void;
      dirty(): boolean;
      role(): { name: string };
    };

    page.ngOnInit();
    page.togglePermission("Booking.View", true);
    page.rename("Front desk");

    expect(page.role().name).toBe("Front desk");
    expect(page.dirty()).toBe(true);
  });
});
