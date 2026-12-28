import {
  ChangeDetectionStrategy,
  Component,
  inject,
  OnInit,
  DestroyRef,
} from "@angular/core";
import { NavigationEnd, Router, RouterOutlet } from "@angular/router";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { filter, map, of, switchMap } from "rxjs";
import { Title } from "@angular/platform-browser";
import { TranslateService } from "@ngx-translate/core";

import { BRAND } from "./core/brand/brand";
import { LanguageService } from "./core/services/language.service";
import { ThemeService } from "./core/services/theme.service";

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "odl-root",
  standalone: true,
  imports: [RouterOutlet],
  template: `<router-outlet />`,
})
export class AppComponent implements OnInit {
  private readonly translate = inject(TranslateService);
  private readonly languageService = inject(LanguageService);
  private readonly title = inject(Title);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  // Injected for its side effect: applies the persisted theme on startup.
  private readonly theme = inject(ThemeService);

  ngOnInit(): void {
    this.translate.addLangs(["en", "ar"]);
    // applyLang() switches ngx-translate AND syncs <html lang>/[dir], so the very
    // first render reflects the persisted language/direction.
    this.languageService.applyLang(this.languageService.currentLang());
    this.title.setTitle(`${BRAND.name} — Admin`);
    this.nameTabAfterPage();
  }

  /** The browser tab says which page it is; `stream` re-translates on a language change. */
  private nameTabAfterPage(): void {
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        map(() => {
          let route = this.router.routerState.snapshot.root;
          while (route.firstChild) route = route.firstChild;
          return [route.data["breadcrumb"]].flat().at(-1) as string | undefined;
        }),
        switchMap((key) => (key ? this.translate.stream(key) : of(""))),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((name) =>
        this.title.setTitle(name ? `${name} — ${BRAND.name}` : `${BRAND.name} — Admin`),
      );
  }
}
