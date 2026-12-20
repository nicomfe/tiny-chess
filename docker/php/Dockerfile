FROM php:8.2-fpm-alpine

RUN apk add --no-cache icu-dev \
    && docker-php-ext-install pdo_mysql intl

COPY php.ini /usr/local/etc/php/conf.d/app.ini
COPY www.conf /usr/local/etc/php-fpm.d/zz-app.conf

COPY --from=composer:2 /usr/bin/composer /usr/local/bin/composer

WORKDIR /var/www/html
