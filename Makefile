VENV_NAME=portfolio
CONDA_BASE := $(shell conda info --base)/envs
VENV_BIN=$(CONDA_BASE)/$(VENV_NAME)/bin
PYTHON=$(VENV_BIN)/python

install:
	conda create --name $(VENV_NAME) python=3.11 -y
	@$(PYTHON) -m pip install -r backend/requirements.txt
	
# Everything a fresh checkout needs. ~/.agents/bin/new-worktree runs it in each new worktree.
# Every checkout shares the conda environment, so it's only made when missing: `make install` would rebuild it.
.PHONY: setup
setup:
	@[ -x $(PYTHON) ] || $(MAKE) install
	@(cd frontend/mobile && npm ci --legacy-peer-deps --silent)

npm-install:
	@(cd frontend/mobile && npm install --legacy-peer-deps)

start-api:
	@(cd backend && $(PYTHON) -m uvicorn backend.main:app --host 0.0.0.0 --port 8000)

start-streamlit:
	@(cd frontend/desktop && python -m streamlit run main.py --server.headless true)

bootstrap:
	@(cd backend && $(PYTHON) -m backend.bootstrap.seed)

start-ibeam:
ifndef IBEAM_ACCOUNT
	$(error IBEAM_ACCOUNT environment variable is required)
endif
ifndef IBEAM_PASSWORD
	$(error IBEAM_PASSWORD environment variable is required)
endif
	@docker run --env IBEAM_ACCOUNT=$(IBEAM_ACCOUNT) --env IBEAM_PASSWORD=$(IBEAM_PASSWORD) -p 7000:5000 voyz/ibeam

pip-freeze:
	@pipreqs backend --force

copy-data:
	@rm -rf ../porfolio-data/prices/ ../porfolio-data/trades/
	@cp -r data/* ../portfolio-data/

run-app:
	@(cd frontend/mobile && npm run ios)

# NOTE: Increment the app.json build number and version first
build-app:
	@(cd frontend/mobile && eas build --platform ios)

# Builds a Release build locally and installs it on the connected iPhone (no EAS)
install-ios:
	@(cd frontend/mobile && scripts/install_ios.sh)

deploy-app:
	@(cd frontend/mobile && eas submit --platform ios)

add-prices:
ifndef ASSET
	$(error ASSET environment variable is required)
endif
	@(cd backend && $(PYTHON) -m backend.bootstrap.add_prices --asset $(ASSET))

sync-trades:
	@(cd backend && $(PYTHON) -m backend.jobs.jobs --trades)

sync-prices:
	@(cd backend && $(PYTHON) -m backend.jobs.jobs --prices)

sync-positions:
	@(cd backend && $(PYTHON) -m backend.jobs.jobs --positions)

sync-backdoor-roth:
	@(cd backend && $(PYTHON) -m backend.jobs.jobs --backdoor-roth)

sync-tax-lots:
	@(cd backend && $(PYTHON) -m backend.jobs.jobs --tax-lots)

export-tax-lots:
	@psql "$(shell grep '^POSTGRES_URL=' .env | cut -d= -f2-)" \
		-c "\copy (select * from tax_lots order by date_sold, asset, id) to 'data/tax_lots.csv' csv header"

contract-id:
ifndef ASSET
	$(error ASSET environment variable is required)
endif
	@(cd backend && $(PYTHON) -m backend.scrapers.ibkr --contract-id --asset $(ASSET))

replatform:
ifndef FROM
	$(error FROM environment variable is required)
endif
ifndef TO
	$(error TO environment variable is required)
endif
ifndef ACCOUNT
	$(error ACCOUNT environment variable is required)
endif
	@(cd backend && $(PYTHON) -m backend.bootstrap.replatform --from $(FROM) --to $(TO) --account $(ACCOUNT)$(if $(ASSET), --asset $(ASSET),)$(if $(filter 1 true yes,$(EXECUTE)), --execute,))

install-dev:
	@$(PYTHON) -m pip install -r backend/requirements-dev.txt

test:
	@(cd backend && $(PYTHON) -m pytest tests -v)

robinhood-connect:
	@(cd backend && $(PYTHON) -m backend.scrapers.robinhood --connect)