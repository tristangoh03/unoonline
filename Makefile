.DEFAULT_GOAL := help
.PHONY: help build up down restart logs ps shell

help:
	@printf '%s\n' 'make build    Build the Docker image' \
	                'make up       Build and run the app' \
	                'make down     Stop and remove the app container' \
	                'make restart  Restart the app container' \
	                'make logs     Follow app logs' \
	                'make ps       Show app container status' \
	                'make shell    Open a shell in the app container'

build:
	docker build -t uno-online .

up: build
	docker run --rm --name uno-online -p 5173:5173 -p 3001:3001 -e PORT=3001 -e DB_PATH=/data/uno.sqlite -e WEB_HOST=0.0.0.0 -v uno-data:/data uno-online

down:
	docker rm -f uno-online 2>/dev/null || true

restart:
	$(MAKE) down
	$(MAKE) up

logs:
	docker logs -f uno-online

ps:
	docker ps --filter name=uno-online

shell:
	docker exec -it uno-online sh
