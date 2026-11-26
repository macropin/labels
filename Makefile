# drawerlabels — 3D-printable drawer labels, with inlaid text.
#
# The label is src/label.ts; it builds as two bodies, each with a
# src/<name>.brep.ts entry for the brepjs CLI: label-body (the clip) and
# label-text (the inlay). Targets act on both, or on one with PART=<name>
# (e.g. `make verify PART=label-text`). Requires Node 24+ (`brew install node`).

PARTS   := $(patsubst src/%.brep.ts,%,$(wildcard src/*.brep.ts))
PART    ?=
SELECT  := $(or $(PART),$(PARTS))
OUT     := out
MEDIA   := media
BREP    := npx brep
PREVIEW_WIDTH := 760

.DEFAULT_GOAL := help

## help: list the available targets and parts
help:
	@echo "drawerlabels — make targets:"
	@echo
	@sed -n 's/^## //p' $(MAKEFILE_LIST) | awk -F': ' '{printf "  \033[1m%-10s\033[0m %s\n", $$1, $$2}'
	@echo
	@echo "parts: $(PARTS)"
	@echo

## install: install the toolchain (brepjs + OCCT kernel)
install: node_modules

node_modules: package.json
	PUPPETEER_SKIP_DOWNLOAD=true npm install
	@touch node_modules

## verify: check each body is valid and matches its declared dimensions
verify: node_modules
	@set -e; for p in $(SELECT); do \
		mkdir -p $(OUT)/$$p; \
		$(BREP) verify src/$$p.brep.ts --check --json $(OUT)/$$p/report.json; \
	done

## labels: write STL pairs for your own text: make labels TEXT='M3 NUTS', or FILE=drawers.txt (a label a line); ARGS='--textHeight=8'
labels: node_modules
	@test -n "$(TEXT)$(FILE)" || { echo "usage: make labels TEXT='M3 NUTS' | FILE=drawers.txt  [ARGS='--font=2 --lengthMode=1 --length=60']"; exit 2; }
	node scripts/export-labels.mjs --out=$(OUT)/labels $(ARGS) $(if $(FILE),--file="$(FILE)") $(if $(TEXT),"$(TEXT)")

## export: write STEP + STL of the default label behind a validity gate
export: node_modules
	@set -e; for p in $(SELECT); do \
		mkdir -p $(OUT)/$$p; \
		$(BREP) export src/$$p.brep.ts --step --stl --out $(OUT)/$$p; \
	done

## render: write iso/front/top/right PNGs into out/<name>/shots (needs Puppeteer's browser)
render: node_modules
	@set -e; for p in $(SELECT); do \
		mkdir -p $(OUT)/$$p; \
		$(BREP) verify src/$$p.brep.ts --check --snapshot $(OUT)/$$p/shots; \
	done

## media: render the README's picture from the web generator's preview (needs Chrome)
media: node_modules
	@mkdir -p $(OUT) $(MEDIA)
	node scripts/render-preview.mjs --out=$(OUT)/preview.png
	@if command -v magick >/dev/null 2>&1; then \
		magick $(OUT)/preview.png \
			-fuzz 4% -trim +repage \
			-bordercolor 'srgb(207,212,220)' -border 48 \
			-filter Lanczos -resize $(PREVIEW_WIDTH)x \
			-strip -define png:exclude-chunks=date,time \
			$(MEDIA)/label.png && echo "picture -> $(MEDIA)/label.png"; \
	else \
		cp $(OUT)/preview.png $(MEDIA)/label.png; \
		echo "picture -> $(MEDIA)/label.png (untrimmed: install imagemagick to crop)"; \
	fi

## preview: open the live viewer for PART, re-evaluating on save
preview: node_modules
	@test -n "$(PART)" || { echo "usage: make preview PART=<name>  (one of: $(PARTS))"; exit 2; }
	$(BREP) preview src/$(PART).brep.ts --watch

## sweep: build the label at the limits of every setting the web generator offers, and every character
sweep: node_modules
	node scripts/sweep-params.mjs

## web: run the web generator locally at http://localhost:5173/drawerlabels/
web: node_modules
	npx vite web

## web-build: type-check and build the web generator into web/dist, as GitHub Pages serves it
web-build: node_modules
	npx tsc -p web
	npx vite build web

## all: verify, sweep and export
all: verify sweep export

## clean: remove generated artifacts
clean:
	rm -rf $(OUT) web/dist

## distclean: clean, and drop node_modules
distclean: clean
	rm -rf node_modules

.PHONY: help install verify labels export render media preview sweep web web-build all clean distclean
