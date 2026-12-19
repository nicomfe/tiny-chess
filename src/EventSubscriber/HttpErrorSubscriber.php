<?php

declare(strict_types=1);

namespace App\EventSubscriber;

use App\Http\Json;
use App\Http\RequestInput;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Component\EventDispatcher\EventSubscriberInterface;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Event\ExceptionEvent;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Symfony\Component\HttpKernel\Exception\MethodNotAllowedHttpException;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Symfony\Component\HttpKernel\KernelEvents;
use Twig\Environment;

final class HttpErrorSubscriber implements EventSubscriberInterface
{
    public function __construct(
        private readonly Environment $twig,
        #[Autowire('%kernel.debug%')] private readonly bool $debug,
    ) {
    }

    public static function getSubscribedEvents(): array
    {
        return [KernelEvents::EXCEPTION => 'onException'];
    }

    public function onException(ExceptionEvent $event): void
    {
        $throwable = $event->getThrowable();
        $request = $event->getRequest();

        if ($throwable instanceof MethodNotAllowedHttpException) {
            $event->setResponse($this->error($request, 405, 'method_not_allowed'));

            return;
        }

        if ($throwable instanceof NotFoundHttpException) {
            $event->setResponse($this->error($request, 404, 'not_found'));

            return;
        }

        if ($throwable instanceof HttpExceptionInterface) {
            $event->setResponse($this->error($request, $throwable->getStatusCode(), 'server_error'));

            return;
        }

        if (RequestInput::wantsJson($request) || !$this->debug) {
            error_log(sprintf(
                'Unhandled %s: %s in %s:%d',
                $throwable::class,
                $throwable->getMessage(),
                $throwable->getFile(),
                $throwable->getLine(),
            ));
            $event->setResponse($this->error($request, 500, 'server_error'));
        }
    }

    private function error(\Symfony\Component\HttpFoundation\Request $request, int $status, string $code): Response
    {
        if (RequestInput::wantsJson($request)) {
            return Json::payload(['error' => $code], $status);
        }

        return new Response(
            $this->twig->render('not-found.html.twig', [
                'title' => 'Page not found',
                'bodyClass' => '',
            ]),
            $status,
        );
    }
}
