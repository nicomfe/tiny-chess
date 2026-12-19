<?php

declare(strict_types=1);

namespace App\Controller;

use App\Http\Json;
use App\Http\RequestInput;
use Chess\Game\ChallengeInput;
use Chess\Game\Challenges;
use Chess\Game\CreatedChallenge;
use Chess\Game\DrawEventLog;
use Chess\Game\InvalidChallengeInput;
use Chess\Game\MatchClock;
use Chess\Game\MatchLinkFactory;
use Chess\Game\MatchSnapshot;
use Chess\Game\MoveLog;
use Chess\Game\PublicMatchState;
use Chess\Game\Role;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\RedirectResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;

final class ChallengeController extends AbstractController
{
    public function __construct(
        private readonly Challenges $challenges,
        private readonly MatchClock $matchClock,
        private readonly MatchLinkFactory $linkFactory,
    ) {
    }

    #[Route('/', name: 'home', methods: ['GET'])]
    public function showCreateForm(): Response
    {
        return $this->render('create.html.twig', [
            'title' => 'New chess challenge',
            'bodyClass' => 'create-home-page',
            'error' => '',
            'minutes' => '5',
            'white' => 'creator',
        ]);
    }

    #[Route('/challenges', name: 'challenge_create', methods: ['POST'])]
    public function create(Request $request): Response
    {
        try {
            $input = ChallengeInput::parse(
                RequestInput::bodyParam($request, 'minutes'),
                RequestInput::bodyParam($request, 'white'),
            );
        } catch (InvalidChallengeInput $e) {
            return $this->render('create.html.twig', [
                'title' => 'New chess challenge',
                'bodyClass' => 'create-home-page',
                'error' => $e->getMessage(),
                'minutes' => RequestInput::bodyParam($request, 'minutes') ?? '5',
                'white' => RequestInput::bodyParam($request, 'white') ?? 'creator',
            ], new Response(status: 422));
        }

        $created = $this->challenges->create($input->timeControl, $input->creatorColor);
        $links = $this->linkFactory->forRequestBaseUrl($request->getSchemeAndHttpHost());

        return new RedirectResponse(
            $links->creatorUrl($created->match->id, $created->creatorToken),
            303,
        );
    }

    #[Route('/api/challenges', name: 'challenge_create_api', methods: ['POST'])]
    public function createViaApi(Request $request): Response
    {
        try {
            $input = ChallengeInput::parse(
                RequestInput::bodyParam($request, 'minutes'),
                RequestInput::bodyParam($request, 'white'),
            );
        } catch (InvalidChallengeInput $e) {
            return Json::payload([
                'error' => 'invalid_input',
                'field' => $e->field,
                'message' => $e->getMessage(),
            ], 422);
        }

        $created = $this->challenges->create($input->timeControl, $input->creatorColor);

        return Json::payload($this->payloadFor($created, $request), 201);
    }

    /** @return array<string, mixed> */
    private function payloadFor(CreatedChallenge $created, Request $request): array
    {
        $match = $created->match;
        $links = $this->linkFactory->forRequestBaseUrl($request->getSchemeAndHttpHost());

        return PublicMatchState::forRole(
            new MatchSnapshot($match, MoveLog::empty()),
            Role::Creator,
            $this->matchClock,
            DrawEventLog::empty(),
        ) + [
            'creatorUrl' => $links->creatorUrl($match->id, $created->creatorToken),
            'playUrl' => $links->playUrl($match->id),
        ];
    }
}
