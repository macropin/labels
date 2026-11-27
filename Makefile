# labels — 3D-printable drawer labels and keyrings, with inlaid text.
#
# The drawer label is src/label.ts and the keyring src/keyring.ts. Each builds
# as several bodies, each with a src/<name>.brep.ts entry for the brepjs CLI:
# label-body (the clip) and label-text (its inlay); keyring-body (the tag),
# keyring-text and keyring-back (its inlays). Targets act on every body, or on
# one with PART=<name> (e.g. `make verify PART=label-text`). Requires Node 24+
# (`brew install node`).

PARTS   := $(patsubst src/%.brep.ts,%,$(wildcard src/*.brep.ts))
PART    ?=
SELECT  := $(or $(PART),$(PARTS))
OUT     := out
MEDIA   := media
BREP    := npx brep
PREVIEW_WIDTH := 760
# The README's pictures: media/<name>.png, each the generator's preview of that
# kind of label at its defaults (label is the drawer label, the first kind).
PICTURES ?= label keyring

.DEFAULT_GOAL := help

## help: list the available targets and parts
help:
	@echo "labels — make targets:"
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

## labels: write the STLs for your own text: make labels TEXT='M3 NUTS', or FILE=drawers.txt (a label a line); TYPE=keyring; ARGS='--textHeight=8'
labels: node_modules
	@test -n "$(TEXT)$(FILE)" || { echo "usage: make labels TEXT='M3 NUTS' | FILE=drawers.txt  [TYPE=keyring] [ARGS='--font=2 --lengthMode=1 --length=60']"; exit 2; }
	node scripts/export-labels.mjs --out=$(OUT)/labels $(if $(TYPE),--type=$(TYPE)) $(ARGS) $(if $(FILE),--file="$(FILE)") $(if $(TEXT),"$(TEXT)")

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

## media: render the README's pictures from the web generator's preview (needs Chrome); PICTURES=keyring for one
media: node_modules
	@mkdir -p $(OUT) $(MEDIA)
	@set -e; for pic in $(PICTURES); do \
		case $$pic in label) hash= ;; *) hash=$$pic ;; esac; \
		node scripts/render-preview.mjs --out=$(OUT)/$$pic-preview.png --hash=$$hash; \
		if command -v magick >/dev/null 2>&1; then \
			magick $(OUT)/$$pic-preview.png \
				-fuzz 4% -trim +repage \
				-bordercolor 'srgb(207,212,220)' -border 48 \
				-filter Lanczos -resize $(PREVIEW_WIDTH)x \
				-strip -define png:exclude-chunks=date,time \
				$(MEDIA)/$$pic.png && echo "picture -> $(MEDIA)/$$pic.png"; \
		else \
			cp $(OUT)/$$pic-preview.png $(MEDIA)/$$pic.png; \
			echo "picture -> $(MEDIA)/$$pic.png (untrimmed: install imagemagick to crop)"; \
		fi; \
	done

## preview: open the live viewer for PART, re-evaluating on save
preview: node_modules
	@test -n "$(PART)" || { echo "usage: make preview PART=<name>  (one of: $(PARTS))"; exit 2; }
	$(BREP) preview src/$(PART).brep.ts --watch

## sweep: build each kind of label at the limits of every setting the web generator offers, and every character
sweep: node_modules
	node scripts/sweep-params.mjs

## web: run the web generator locally at http://localhost:5173/labels/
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
